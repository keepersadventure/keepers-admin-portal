const { getAdminClient, getAnonClient } = require('../config/supabase');
const { query, withTransaction } = require('../config/db');
const { AppError } = require('../utils/AppError');
const { writeAudit } = require('./auditService');
const { loadAuthContext } = require('../middleware/auth');
const { usernameCandidate, usernameFromEmail } = require('../utils/username');
const {
  resolveSignupLevelCode,
  formatLevel,
  SIGNUP_LEVEL_CODES,
  SIGNUP_ALLOWED_RANK_GROUPS,
} = require('./progressionLevels');
const { queueOutboundEmail, sendOutboundEmail } = require('./outboundMail');
const { buildSignupReceivedEmail } = require('../email/templates/signupReceived');
const { buildPasswordResetEmail } = require('../email/templates/passwordReset');
const { env } = require('../config/env');
const {
  resolvePasswordResetRedirect,
  applyPasswordResetRedirect,
} = require('../utils/password-reset-redirect');

async function getMembershipLevelByCode(code) {
  const res = await query(
    `SELECT * FROM membership_levels WHERE code = $1 AND is_active = TRUE`,
    [code.toLowerCase()],
  );
  return res.rows[0] || null;
}

/**
 * Public catalog for signup "Your Level" — only ranks below Pre-Ranger.
 */
async function listSignupLevels() {
  const res = await query(
    `SELECT *
     FROM membership_levels
     WHERE is_active = TRUE
       AND rank_group = ANY($1::text[])
       AND code = ANY($2::text[])
     ORDER BY rank ASC`,
    [SIGNUP_ALLOWED_RANK_GROUPS, SIGNUP_LEVEL_CODES],
  );
  return {
    levels: res.rows.map(formatLevel).filter(Boolean),
    total: res.rows.length,
  };
}

async function getRoleByCode(code) {
  const res = await query(`SELECT * FROM roles WHERE code = $1`, [code]);
  return res.rows[0] || null;
}

async function isUsernameTaken(handle) {
  const existing = await query(
    `SELECT id FROM member_profiles WHERE lower(username) = lower($1)`,
    [handle],
  );
  return existing.rowCount > 0;
}

async function allocateUniqueUsername(preferred, email) {
  const base = preferred || usernameFromEmail(email);
  for (let attempt = 1; attempt <= 999; attempt += 1) {
    const candidate = usernameCandidate(base, attempt);
    if (!(await isUsernameTaken(candidate))) {
      return candidate;
    }
  }
  return usernameCandidate(`${usernameFromEmail(email)}${Date.now().toString(36)}`, 1);
}

function isUniqueViolation(err, field) {
  if (err?.code !== '23505') return false;
  const haystack = `${err.constraint || ''} ${err.detail || ''} ${err.message || ''}`.toLowerCase();
  return haystack.includes(field);
}

async function signup(payload, req) {
  const admin = getAdminClient();
  const anon = getAnonClient();
  if (!admin || !anon) {
    throw new AppError(503, 'AUTH_NOT_CONFIGURED', 'Supabase Auth is not configured');
  }

  const {
    email,
    password,
    firstName,
    lastName,
    username,
    phone,
    nationality,
    gender,
    emergencyContact,
    avatarUrl,
    vehicle,
    social,
    membershipLevelCode,
    agreementAccepted,
  } = payload;

  if (!agreementAccepted) {
    throw new AppError(400, 'AGREEMENT_REQUIRED', 'You must accept the terms and privacy policy');
  }

  const levelResolution = resolveSignupLevelCode(membershipLevelCode);
  if (!levelResolution.ok) {
    if (levelResolution.reason === 'LEVEL_REQUIRED') {
      throw new AppError(
        400,
        'LEVEL_REQUIRED',
        'Your Level is required. Choose a driving level below Pre-Ranger.',
      );
    }
    throw new AppError(
      400,
      'LEVEL_NOT_ALLOWED',
      'Selected level is not allowed at signup. Choose a level below Pre-Ranger.',
    );
  }

  const existingEmail = await query(
    `SELECT id FROM member_profiles WHERE lower(email) = lower($1) AND deleted_at IS NULL`,
    [email],
  );
  if (existingEmail.rowCount > 0) {
    throw new AppError(
      409,
      'EMAIL_TAKEN',
      'An account with this email already exists. Sign in or reset your password.',
    );
  }

  // Names are not unique. Signup usernames are internal handles, so collisions get a suffix.
  let allocatedUsername = await allocateUniqueUsername(
    username || usernameFromEmail(email),
    email,
  );

  const startingLevel = await getMembershipLevelByCode(levelResolution.code);
  if (!startingLevel) {
    throw new AppError(
      400,
      'LEVEL_NOT_FOUND',
      'Selected driving level is not available. Choose another level below Pre-Ranger.',
    );
  }
  const memberRole = await getRoleByCode('member');

  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      first_name: firstName,
      last_name: lastName,
      username: allocatedUsername,
    },
  });

  if (error || !created?.user) {
    const message = error?.message || 'Unable to create account';
    if (/already|registered|exists/i.test(message)) {
      throw new AppError(
        409,
        'EMAIL_TAKEN',
        'An account with this email already exists. Sign in or reset your password.',
      );
    }
    throw new AppError(400, 'SIGNUP_FAILED', message);
  }

  const userId = created.user.id;

  const insertSignupProfile = async (handle) => {
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO member_profiles (
          id, first_name, last_name, username, email, phone, nationality, gender,
          avatar_url, membership_level_id, status, agreement_accepted_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending', NOW())`,
        [
          userId,
          firstName,
          lastName,
          handle,
          email.toLowerCase(),
          phone || null,
          nationality || null,
          gender || null,
          avatarUrl || null,
          startingLevel.id,
        ],
      );

      await client.query(
        `INSERT INTO membership_history (
           member_id, from_level_id, to_level_id, change_reason, changed_by
         ) VALUES ($1, NULL, $2, 'signup_declared', $1)`,
        [userId, startingLevel.id],
      );

      if (vehicle) {
        await client.query(
          `INSERT INTO vehicles (user_id, manufacturer, model, model_year, vin, image_url, is_primary)
           VALUES ($1,$2,$3,$4,$5,$6,TRUE)`,
          [
            userId,
            vehicle.manufacturer,
            vehicle.model,
            vehicle.year || null,
            vehicle.vin || null,
            vehicle.image || null,
          ],
        );
      }

      if (emergencyContact) {
        await client.query(
          `INSERT INTO emergency_contacts (user_id, phone) VALUES ($1, $2)`,
          [userId, emergencyContact],
        );
      }

      if (social) {
        for (const platform of ['instagram', 'facebook', 'tiktok']) {
          if (social[platform]) {
            await client.query(
              `INSERT INTO social_links (user_id, platform, handle_or_url)
               VALUES ($1, $2, $3)`,
              [userId, platform, social[platform]],
            );
          }
        }
      }

      await client.query(
        `INSERT INTO notification_preferences (user_id) VALUES ($1)`,
        [userId],
      );

      if (memberRole) {
        await client.query(
          `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2)`,
          [userId, memberRole.id],
        );
      }
    });
  };

  try {
    await insertSignupProfile(allocatedUsername);
  } catch (err) {
    if (isUniqueViolation(err, 'username')) {
      allocatedUsername = await allocateUniqueUsername(
        `${allocatedUsername}${Date.now().toString(36)}`,
        email,
      );
      try {
        await insertSignupProfile(allocatedUsername);
      } catch (retryErr) {
        await admin.auth.admin.deleteUser(userId);
        if (isUniqueViolation(retryErr, 'email')) {
          throw new AppError(
            409,
            'EMAIL_TAKEN',
            'An account with this email already exists. Sign in or reset your password.',
          );
        }
        throw retryErr;
      }
    } else {
      await admin.auth.admin.deleteUser(userId);
      if (isUniqueViolation(err, 'email')) {
        throw new AppError(
          409,
          'EMAIL_TAKEN',
          'An account with this email already exists. Sign in or reset your password.',
        );
      }
      throw err;
    }
  }

  await writeAudit({
    actorId: userId,
    action: 'member.signup',
    entityType: 'member_profiles',
    entityId: userId,
    metadata: {
      email,
      username: allocatedUsername,
      status: 'pending',
      membershipLevelCode: startingLevel.code,
    },
    req,
  });

  // Branded under-approval mail — never block or fail signup on SMTP.
  try {
    const emailService = require('./emailService');
    const queued = await emailService.enqueueSignupReceivedEmail(userId);
    if (!queued?.queued && queued?.reason !== 'already_sent') {
      const memberName = `${firstName || ''} ${lastName || ''}`.trim() || firstName;
      const mail = buildSignupReceivedEmail({
        memberName,
        logoUrl: require('../config/env').env.emailLogoUrl,
      });
      queueOutboundEmail({
        to: email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        tags: { type: 'signup_received' },
      });
    }
  } catch (err) {
    console.warn('[email] signup received queue error:', err?.message || 'unknown');
  }

  return {
    userId,
    email,
    status: 'pending',
    message: 'Registration received. An Admin must approve your membership before you can sign in.',
  };
}

async function login(email, password) {
  const anon = getAnonClient();
  if (!anon) {
    throw new AppError(503, 'AUTH_NOT_CONFIGURED', 'Supabase Auth is not configured');
  }

  const { data, error } = await anon.auth.signInWithPassword({ email, password });
  if (error || !data?.session) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const ctx = await loadAuthContext(data.user.id);
  if (!ctx.profile) {
    // Soft-deleted / scrubbed profiles are excluded from loadAuthContext
    const gone = await query(
      `SELECT id FROM member_profiles WHERE id = $1 AND deleted_at IS NOT NULL`,
      [data.user.id],
    );
    if (gone.rows[0]) {
      throw new AppError(403, 'ACCOUNT_DELETED', 'This account has been permanently deleted');
    }
    throw new AppError(403, 'PROFILE_REQUIRED', 'Member profile not found');
  }

  if (ctx.profile.status === 'pending') {
    // Still return session so Admin portal can... no, members pending shouldn't use app.
    // Admins created via seed won't be pending. Reject app access for pending.
    return {
      session: data.session,
      user: summarizeUser(data.user, ctx),
      accessBlocked: true,
      blockReason: 'PENDING_APPROVAL',
      message: 'Your membership is pending Admin approval',
    };
  }

  if (ctx.profile.status === 'suspended') {
    throw new AppError(403, 'SUSPENDED', 'Your account has been deactivated');
  }
  if (ctx.profile.deleted_at) {
    throw new AppError(403, 'ACCOUNT_DELETED', 'This account has been permanently deleted');
  }
  if (ctx.profile.status === 'rejected') {
    throw new AppError(403, 'REJECTED', 'Your membership application was rejected');
  }

  return {
    session: data.session,
    user: summarizeUser(data.user, ctx),
    accessBlocked: false,
  };
}

async function me(userId) {
  const ctx = await loadAuthContext(userId);
  if (!ctx.profile) {
    throw new AppError(404, 'NOT_FOUND', 'Profile not found');
  }

  const vehicle = await query(
    `SELECT * FROM vehicles WHERE user_id = $1 AND deleted_at IS NULL ORDER BY is_primary DESC, created_at ASC LIMIT 1`,
    [userId],
  );
  const social = await query(`SELECT platform, handle_or_url FROM social_links WHERE user_id = $1`, [
    userId,
  ]);
  const emergency = await query(
    `SELECT id, name, phone, relationship FROM emergency_contacts WHERE user_id = $1`,
    [userId],
  );
  const prefs = await query(`SELECT * FROM notification_preferences WHERE user_id = $1`, [userId]);

  const socialMap = {};
  for (const row of social.rows) socialMap[row.platform] = row.handle_or_url;

  return {
    id: ctx.profile.id,
    firstName: ctx.profile.first_name,
    lastName: ctx.profile.last_name,
    username: ctx.profile.username,
    email: ctx.profile.email,
    phone: ctx.profile.phone,
    nationality: ctx.profile.nationality,
    gender: ctx.profile.gender,
    avatar: ctx.profile.avatar_url,
    membership:
      ctx.profile.membership_display_name ||
      ctx.profile.membership_name ||
      ctx.profile.membership_code,
    membershipDisplayName:
      ctx.profile.membership_display_name || ctx.profile.membership_name,
    membershipCode: ctx.profile.membership_code,
    membershipRank: ctx.profile.membership_rank,
    membershipRankGroup: ctx.profile.membership_rank_group,
    membershipLevelNumber: ctx.profile.membership_level_number,
    completedTrips: ctx.profile.completed_trips,
    status: ctx.profile.status,
    roles: ctx.roles,
    permissions: ctx.permissions,
    vehicle: vehicle.rows[0]
      ? {
          id: vehicle.rows[0].id,
          manufacturer: vehicle.rows[0].manufacturer,
          model: vehicle.rows[0].model,
          year: vehicle.rows[0].model_year,
          vin: vehicle.rows[0].vin,
          image: vehicle.rows[0].image_url,
        }
      : null,
    social: socialMap,
    emergencyContacts: emergency.rows,
    notificationPrefs: prefs.rows[0]
      ? {
          trips: prefs.rows[0].trips,
          events: prefs.rows[0].events,
          club: prefs.rows[0].club,
          registrations: prefs.rows[0].registrations !== false,
          ratings: prefs.rows[0].ratings !== false,
          community: prefs.rows[0].community !== false,
          rewards: prefs.rows[0].rewards !== false,
          marketplace: prefs.rows[0].marketplace !== false,
          academy: prefs.rows[0].academy !== false,
        }
      : {
          trips: true,
          events: true,
          club: true,
          registrations: true,
          ratings: true,
          community: true,
          rewards: true,
          marketplace: true,
          academy: true,
        },
    privacy: {
      showVehicle: ctx.profile.privacy_show_vehicle,
      showSocial: ctx.profile.privacy_show_social,
    },
  };
}

function summarizeUser(authUser, ctx) {
  return {
    id: authUser.id,
    email: authUser.email,
    status: ctx.profile?.status,
    roles: ctx.roles,
    permissions: ctx.permissions,
    firstName: ctx.profile?.first_name,
    lastName: ctx.profile?.last_name,
    username: ctx.profile?.username,
    phone: ctx.profile?.phone,
    avatar: ctx.profile?.avatar_url,
    membership:
      ctx.profile?.membership_display_name ||
      ctx.profile?.membership_name ||
      ctx.profile?.membership_code,
    membershipDisplayName:
      ctx.profile?.membership_display_name || ctx.profile?.membership_name,
    membershipCode: ctx.profile?.membership_code,
    membershipRank: ctx.profile?.membership_rank,
    completedTrips: ctx.profile?.completed_trips || 0,
  };
}

async function requestPasswordReset(email, redirectTo) {
  const admin = getAdminClient();
  const anon = getAnonClient();
  if (!admin || !anon) {
    throw new AppError(503, 'AUTH_NOT_CONFIGURED', 'Supabase Auth is not configured');
  }
  const normalized = String(email || '')
    .trim()
    .toLowerCase();
  const target = resolvePasswordResetRedirect(redirectTo, {
    configuredUrl: env.mobileResetRedirectUrl,
    nodeEnv: env.nodeEnv,
  });

  // Always return the same message to avoid email enumeration.
  const generic = {
    message: 'If an account exists, a password reset link has been sent',
  };
  if (!normalized) return generic;

  const { getEmailProvider } = require('../email/providers');
  const providerName = getEmailProvider().name;
  const canSendBranded = providerName === 'smtp' || providerName === 'resend';

  try {
    if (canSendBranded) {
      // Generate recovery link without Supabase sending its own email.
      const { data, error } = await admin.auth.admin.generateLink({
        type: 'recovery',
        email: normalized,
        options: { redirectTo: target },
      });
      if (!error && data?.properties?.action_link) {
        const profile = await query(
          `SELECT first_name FROM member_profiles
           WHERE lower(email) = lower($1) AND deleted_at IS NULL
           LIMIT 1`,
          [normalized],
        );
        const mail = buildPasswordResetEmail({
          resetUrl: applyPasswordResetRedirect(data.properties.action_link, target),
          memberName: profile.rows[0]?.first_name || 'Adventurer',
        });
        // Await with timeout (outboundMail). If Render SMTP is blocked, fall back.
        const sent = await sendOutboundEmail({
          to: normalized,
          subject: mail.subject,
          html: mail.html,
          text: mail.text,
          tags: { type: 'password_reset' },
        });
        if (sent.ok) {
          return generic;
        }
        console.warn(
          '[email] password reset SMTP/resend failed; falling back to Supabase mailer:',
          sent.error || sent.reason || sent.provider || 'unknown',
        );
      } else {
        console.warn(
          '[email] password reset generateLink failed; falling back to Supabase mailer:',
          error?.message || 'no action_link',
        );
      }
    } else {
      console.warn(
        '[email] password reset: branded provider not configured; using Supabase mailer',
      );
    }

    // Fallback: Supabase Auth sends the reset email (may not be notifications@).
    const { error: resetError } = await anon.auth.resetPasswordForEmail(
      normalized,
      { redirectTo: target },
    );
    if (resetError) {
      console.warn(
        '[email] password reset Supabase mailer failed:',
        resetError.message || 'unknown',
      );
    }
  } catch (err) {
    console.warn('[email] password reset error:', err?.message || 'unknown');
  }

  return generic;
}

async function changePassword(userId, email, currentPassword, nextPassword) {
  const anon = getAnonClient();
  const admin = getAdminClient();
  if (!anon || !admin) {
    throw new AppError(503, 'AUTH_NOT_CONFIGURED', 'Supabase Auth is not configured');
  }
  if (!nextPassword || nextPassword.length < 8) {
    throw new AppError(400, 'VALIDATION_ERROR', 'New password must be at least 8 characters');
  }
  if (currentPassword === nextPassword) {
    throw new AppError(400, 'VALIDATION_ERROR', 'New password must be different from the current password');
  }

  const { error: verifyError } = await anon.auth.signInWithPassword({
    email,
    password: currentPassword,
  });
  if (verifyError) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect');
  }

  const { error } = await admin.auth.admin.updateUserById(userId, {
    password: nextPassword,
  });
  if (error) {
    throw new AppError(400, 'PASSWORD_UPDATE_FAILED', error.message);
  }

  return { message: 'Password updated successfully' };
}

async function setPasswordWithRecoveryToken(accessToken, nextPassword) {
  const admin = getAdminClient();
  if (!admin) {
    throw new AppError(503, 'AUTH_NOT_CONFIGURED', 'Supabase Auth is not configured');
  }
  if (!accessToken) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Recovery token is required');
  }
  if (!nextPassword || nextPassword.length < 8) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Password must be at least 8 characters');
  }

  const { data, error } = await admin.auth.getUser(accessToken);
  if (error || !data?.user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired recovery link');
  }

  const { error: updateError } = await admin.auth.admin.updateUserById(data.user.id, {
    password: nextPassword,
  });
  if (updateError) {
    throw new AppError(400, 'PASSWORD_UPDATE_FAILED', updateError.message);
  }

  return { message: 'Password updated successfully', email: data.user.email };
}

/**
 * Shared permanent delete pipeline used by:
 * - authenticated in-app delete (password reauth)
 * - public web delete after email ownership verification
 * - admin permanent delete
 *
 * All paths delegate to the centralized account deletion service.
 */
async function executeAccountDeletion(userId, req, meta = {}) {
  const { permanentlyDeleteAccount } = require('./accountDeletionService');
  return permanentlyDeleteAccount(userId, req, {
    ...meta,
    requestedBy: meta.requestedBy || userId,
  });
}

async function deleteAccount(userId, email, currentPassword, req, confirmation = {}) {
  const anon = getAnonClient();
  const admin = getAdminClient();
  if (!anon || !admin) {
    throw new AppError(503, 'AUTH_NOT_CONFIGURED', 'Supabase Auth is not configured');
  }
  if (confirmation.confirm !== true && confirmation.confirm !== 'true') {
    throw new AppError(
      400,
      'CONFIRMATION_REQUIRED',
      'Explicit confirmation is required to delete this account',
    );
  }
  if (!currentPassword) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Password confirmation is required');
  }

  const { error: verifyError } = await anon.auth.signInWithPassword({
    email,
    password: currentPassword,
  });
  if (verifyError) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Password confirmation failed');
  }

  return executeAccountDeletion(userId, req, {
    source: 'self_serve_password',
    requestedBy: userId,
  });
}

module.exports = {
  signup,
  listSignupLevels,
  login,
  me,
  requestPasswordReset,
  changePassword,
  setPasswordWithRecoveryToken,
  deleteAccount,
  executeAccountDeletion,
  getMembershipLevelByCode,
  getRoleByCode,
};
