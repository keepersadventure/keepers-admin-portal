const { query } = require('../config/db');
const { env } = require('../config/env');
const { AppError } = require('../utils/AppError');
const { hasPermission } = require('../middleware/auth');
const { roleDisplayName } = require('../constants/roleDisplay');
const { getEmailProvider } = require('../email/providers');
const { sendOutboundEmail } = require('./outboundMail');
const { buildWelcomeApprovalEmail } = require('../email/templates/welcomeApproval');
const { buildSignupReceivedEmail } = require('../email/templates/signupReceived');

const WELCOME_TEMPLATE = 'welcome_approval';
const SIGNUP_TEMPLATE = 'signup_received';
const MAX_ATTEMPTS = 5;

/** Statuses shown in Admin UI (provider-accepted ≠ inbox delivery). */
const ADMIN_STATUS = {
  pending: 'pending',
  sending: 'pending',
  sent: 'sent',
  failed: 'failed',
};

function welcomeIdempotencyKey(memberId) {
  return `${WELCOME_TEMPLATE}:${memberId}`;
}

function signupIdempotencyKey(memberId) {
  return `${SIGNUP_TEMPLATE}:${memberId}`;
}

function isMissingEmailOutbox(err) {
  const code = String(err?.code || '');
  const message = String(err?.message || err || '');
  return code === '42P01' || /email_deliveries/i.test(message);
}

async function sendWelcomeDirect(member) {
  const payload = buildWelcomePayload(member);
  const content = buildWelcomeApprovalEmail({
    memberName: payload.memberName,
    membershipNumber: payload.membershipNumber,
    membershipRole: payload.membershipRole,
    appAccessUrl: payload.appAccessUrl,
    logoUrl: payload.logoUrl,
  });
  const sent = await sendOutboundEmail({
    to: member.email,
    subject: content.subject,
    html: content.html,
    text: content.text,
    tags: { type: WELCOME_TEMPLATE, member_id: String(member.id) },
  });
  if (!sent.ok) {
    console.warn(
      '[email] welcome direct send failed:',
      sent.error || sent.reason || sent.provider || 'unknown',
    );
  }
  return {
    queued: Boolean(sent.ok),
    reason: sent.ok ? 'sent_direct' : sent.reason || 'direct_send_failed',
  };
}

async function sendSignupDirect(member) {
  const payload = buildSignupPayload(member);
  const content = buildSignupReceivedEmail({
    memberName: payload.memberName,
    logoUrl: payload.logoUrl,
  });
  const sent = await sendOutboundEmail({
    to: member.email,
    subject: content.subject,
    html: content.html,
    text: content.text,
    tags: { type: SIGNUP_TEMPLATE, member_id: String(member.id) },
  });
  if (!sent.ok) {
    console.warn(
      '[email] signup direct send failed:',
      sent.error || sent.reason || sent.provider || 'unknown',
    );
  }
  return {
    queued: Boolean(sent.ok),
    reason: sent.ok ? 'sent_direct' : sent.reason || 'direct_send_failed',
  };
}

function resolveMembershipRoleLabel(roles) {
  const codes = new Set((roles || []).map((r) => String(r.code || r).toLowerCase()));
  if (codes.has('marshall')) return roleDisplayName('marshall');
  if (codes.has('pre_marshall')) return roleDisplayName('pre_marshall');
  return null;
}

function mapAdminDelivery(row) {
  if (!row) return null;
  return {
    status: ADMIN_STATUS[row.status] || row.status,
    attemptCount: Number(row.attempt_count || 0),
    sentAt: row.sent_at || null,
    lastAttemptAt: row.last_attempt_at || null,
    lastError: row.status === 'failed' ? row.last_error || null : null,
  };
}

async function getWelcomeEmailDelivery(memberId) {
  try {
    const res = await query(
      `SELECT status, attempt_count, sent_at, last_attempt_at, last_error
       FROM email_deliveries
       WHERE member_id = $1 AND template_code = $2`,
      [memberId, WELCOME_TEMPLATE],
    );
    return mapAdminDelivery(res.rows[0] || null);
  } catch (err) {
    if (isMissingEmailOutbox(err)) return null;
    throw err;
  }
}

async function loadMemberForWelcome(memberId) {
  const res = await query(
    `SELECT id, first_name, last_name, email, membership_number, status
     FROM member_profiles
     WHERE id = $1 AND deleted_at IS NULL`,
    [memberId],
  );
  const mp = res.rows[0];
  if (!mp) return null;

  const roles = await query(
    `SELECT r.code FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = $1`,
    [memberId],
  );

  return {
    id: mp.id,
    firstName: mp.first_name,
    lastName: mp.last_name,
    name: `${mp.first_name || ''} ${mp.last_name || ''}`.trim(),
    email: mp.email,
    membershipNumber: mp.membership_number || null,
    status: mp.status,
    roles: roles.rows,
  };
}

function buildWelcomePayload(member) {
  const membershipRole = resolveMembershipRoleLabel(member.roles);
  const appAccessUrl = (env.emailAppAccessUrl || '').trim() || null;
  const logoUrl = (env.emailLogoUrl || '').trim() || null;

  return {
    memberName: member.name || member.firstName || 'Adventurer',
    ...(member.membershipNumber ? { membershipNumber: member.membershipNumber } : {}),
    ...(membershipRole ? { membershipRole } : {}),
    ...(appAccessUrl ? { appAccessUrl } : {}),
    ...(logoUrl ? { logoUrl } : {}),
  };
}

function buildSignupPayload(member) {
  const logoUrl = (env.emailLogoUrl || '').trim() || null;
  return {
    memberName: member.name || member.firstName || 'Adventurer',
    ...(logoUrl ? { logoUrl } : {}),
  };
}

async function insertDeliveryRow({ memberId, templateCode, toEmail, idempotencyKey, payload }) {
  const inserted = await query(
    `INSERT INTO email_deliveries (
       member_id, template_code, to_email, status, idempotency_key, payload_snapshot
     ) VALUES ($1, $2, $3, 'pending', $4, $5::jsonb)
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id, status`,
    [memberId, templateCode, toEmail, idempotencyKey, JSON.stringify(payload)],
  );

  let deliveryId = inserted.rows[0]?.id || null;
  if (deliveryId) return { deliveryId, existingStatus: null };

  const existing = await query(
    `SELECT id, status FROM email_deliveries WHERE idempotency_key = $1`,
    [idempotencyKey],
  );
  const row = existing.rows[0];
  if (!row) return { deliveryId: null, existingStatus: 'conflict_missing' };
  return { deliveryId: row.id, existingStatus: row.status };
}

/**
 * Create an idempotent welcome delivery row and attempt send asynchronously.
 * Must only be called after a genuine first approval (pending/rejected → approved).
 * Never throws to callers — approval must not roll back on email failure.
 */
async function enqueueWelcomeEmailOnApproval(memberId) {
  try {
    const member = await loadMemberForWelcome(memberId);
    if (!member) {
      // eslint-disable-next-line no-console
      console.warn(`[email] welcome skip: member ${memberId} not found`);
      return { queued: false, reason: 'not_found' };
    }
    if (member.status !== 'approved') {
      return { queued: false, reason: 'not_approved' };
    }
    if (!member.email) {
      // eslint-disable-next-line no-console
      console.warn(`[email] welcome skip: member ${memberId} has no email`);
      return { queued: false, reason: 'missing_email' };
    }

    const payload = buildWelcomePayload(member);
    const idempotencyKey = welcomeIdempotencyKey(memberId);
    const inserted = await insertDeliveryRow({
      memberId,
      templateCode: WELCOME_TEMPLATE,
      toEmail: member.email,
      idempotencyKey,
      payload,
    });

    if (!inserted.deliveryId) {
      return { queued: false, reason: inserted.existingStatus || 'conflict_missing' };
    }
    if (inserted.existingStatus === 'sent') {
      return { queued: false, reason: 'already_sent', deliveryId: inserted.deliveryId };
    }

    await scheduleDeliveryAttempt(inserted.deliveryId);
    return { queued: true, deliveryId: inserted.deliveryId };
  } catch (err) {
    if (isMissingEmailOutbox(err)) {
      console.warn('[email] welcome outbox unavailable; sending directly');
      try {
        const member = await loadMemberForWelcome(memberId);
        if (!member || member.status !== 'approved' || !member.email) {
          return { queued: false, reason: 'not_approved' };
        }
        return await sendWelcomeDirect(member);
      } catch (directErr) {
        console.error(
          '[email] welcome direct send failed (approval unaffected):',
          directErr?.message || directErr,
        );
        return { queued: false, reason: 'enqueue_error' };
      }
    }
    // eslint-disable-next-line no-console
    console.error('[email] welcome enqueue failed (approval unaffected):', err?.message || err);
    return { queued: false, reason: 'enqueue_error' };
  }
}

/**
 * Create an idempotent signup-received delivery row and attempt send asynchronously.
 * Never throws to callers — signup must not fail on email errors.
 */
async function enqueueSignupReceivedEmail(memberId) {
  try {
    const member = await loadMemberForWelcome(memberId);
    if (!member) {
      console.warn(`[email] signup skip: member ${memberId} not found`);
      return { queued: false, reason: 'not_found' };
    }
    if (!member.email) {
      console.warn(`[email] signup skip: member ${memberId} has no email`);
      return { queued: false, reason: 'missing_email' };
    }

    const payload = buildSignupPayload(member);
    const inserted = await insertDeliveryRow({
      memberId,
      templateCode: SIGNUP_TEMPLATE,
      toEmail: member.email,
      idempotencyKey: signupIdempotencyKey(memberId),
      payload,
    });

    if (!inserted.deliveryId) {
      return { queued: false, reason: inserted.existingStatus || 'conflict_missing' };
    }
    if (inserted.existingStatus === 'sent') {
      return { queued: false, reason: 'already_sent', deliveryId: inserted.deliveryId };
    }

    await scheduleDeliveryAttempt(inserted.deliveryId);
    return { queued: true, deliveryId: inserted.deliveryId };
  } catch (err) {
    if (isMissingEmailOutbox(err)) {
      console.warn('[email] signup outbox unavailable; sending directly');
      try {
        const member = await loadMemberForWelcome(memberId);
        if (!member || !member.email) {
          return { queued: false, reason: 'missing_email' };
        }
        return await sendSignupDirect(member);
      } catch (directErr) {
        console.error(
          '[email] signup direct send failed (signup unaffected):',
          directErr?.message || directErr,
        );
        return { queued: false, reason: 'enqueue_error' };
      }
    }
    console.error('[email] signup enqueue failed (signup unaffected):', err?.message || err);
    return { queued: false, reason: 'enqueue_error' };
  }
}

/** When true, enqueue awaits the send attempt (tests only). */
let syncDeliveryForTests = false;

function setSyncDeliveryForTests(enabled) {
  syncDeliveryForTests = Boolean(enabled);
}

function scheduleDeliveryAttempt(deliveryId) {
  const run = () =>
    attemptDelivery(deliveryId).catch((err) => {
      // eslint-disable-next-line no-console
      console.error(`[email] delivery ${deliveryId} failed:`, err?.message || err);
    });

  if (syncDeliveryForTests) {
    return run();
  }
  setImmediate(run);
  return undefined;
}

/**
 * Claim a delivery row and send via the configured provider.
 * Idempotent: skips if already sent; refuses if attempts exhausted.
 */
async function attemptDelivery(deliveryId) {
  const claimed = await query(
    `UPDATE email_deliveries
     SET status = 'sending',
         attempt_count = attempt_count + 1,
         last_attempt_at = NOW(),
         updated_at = NOW(),
         last_error = NULL
     WHERE id = $1
       AND status IN ('pending', 'failed')
       AND attempt_count < $2
     RETURNING *`,
    [deliveryId, MAX_ATTEMPTS],
  );

  const row = claimed.rows[0];
  if (!row) {
    const current = await query(`SELECT id, status FROM email_deliveries WHERE id = $1`, [
      deliveryId,
    ]);
    return {
      ok: false,
      reason: current.rows[0]?.status === 'sent' ? 'already_sent' : 'not_claimable',
    };
  }

  const member = await loadMemberForWelcome(row.member_id);
  const templateCode = row.template_code || WELCOME_TEMPLATE;

  if (templateCode === SIGNUP_TEMPLATE) {
    if (!member || !row.to_email) {
      await markFailed(row.id, 'Member is not available; signup email aborted');
      return { ok: false, reason: 'not_found' };
    }
    const snapshot =
      row.payload_snapshot && typeof row.payload_snapshot === 'object'
        ? row.payload_snapshot
        : buildSignupPayload(member);
    const content = buildSignupReceivedEmail({
      memberName: snapshot.memberName || member.name,
      logoUrl: snapshot.logoUrl || env.emailLogoUrl || undefined,
    });
    return dispatchClaimedDelivery(row, content, SIGNUP_TEMPLATE);
  }

  if (!member || member.status !== 'approved') {
    await markFailed(row.id, 'Member is not approved; welcome email aborted');
    return { ok: false, reason: 'not_approved' };
  }

  const snapshot =
    row.payload_snapshot && typeof row.payload_snapshot === 'object'
      ? row.payload_snapshot
      : buildWelcomePayload(member);

  const content = buildWelcomeApprovalEmail({
    memberName: snapshot.memberName || member.name,
    membershipNumber: snapshot.membershipNumber || member.membershipNumber || undefined,
    membershipRole: snapshot.membershipRole || undefined,
    appAccessUrl: snapshot.appAccessUrl || env.emailAppAccessUrl || undefined,
    logoUrl: snapshot.logoUrl || env.emailLogoUrl || undefined,
  });

  return dispatchClaimedDelivery(row, content, WELCOME_TEMPLATE);
}

async function dispatchClaimedDelivery(row, content, templateCode) {
  const provider = getEmailProvider();
  let sendResult;
  try {
    sendResult = await provider.send({
      to: row.to_email,
      subject: content.subject,
      html: content.html,
      text: content.text,
      replyTo: env.emailReplyTo || undefined,
      tags: {
        template: templateCode,
        member_id: String(row.member_id),
      },
    });
  } catch (err) {
    sendResult = {
      accepted: false,
      messageId: null,
      provider: provider.name || 'unknown',
      error: err?.message ? String(err.message).slice(0, 500) : 'Provider threw',
    };
  }

  if (sendResult.accepted) {
    await query(
      `UPDATE email_deliveries
       SET status = 'sent',
           provider = $2,
           provider_message_id = $3,
           last_error = NULL,
           sent_at = NOW(),
           updated_at = NOW()
       WHERE id = $1`,
      [row.id, sendResult.provider || provider.name, sendResult.messageId],
    );
    console.info(
      `[email] ${templateCode} accepted by provider=${sendResult.provider} delivery=${row.id} messageId=${sendResult.messageId || 'n/a'} (not inbox confirmation)`,
    );
    return { ok: true, accepted: true, messageId: sendResult.messageId };
  }

  await markFailed(row.id, sendResult.error || 'Provider rejected send', sendResult.provider);
  return { ok: false, reason: 'provider_rejected', error: sendResult.error };
}

async function markFailed(deliveryId, error, provider = null) {
  await query(
    `UPDATE email_deliveries
     SET status = 'failed',
         last_error = $2,
         provider = COALESCE($3, provider),
         updated_at = NOW()
     WHERE id = $1`,
    [deliveryId, String(error || 'Unknown error').slice(0, 500), provider],
  );
}

/**
 * Safe admin retry for failed (or stuck pending) welcome emails.
 * Never re-sends when status is already sent.
 */
async function retryWelcomeEmail(memberId, actor) {
  if (!hasPermission(actor, 'members.manage')) {
    throw new AppError(403, 'FORBIDDEN', 'Cannot manage member email delivery');
  }

  const member = await loadMemberForWelcome(memberId);
  if (!member) throw new AppError(404, 'NOT_FOUND', 'Member not found');
  if (member.status !== 'approved') {
    throw new AppError(400, 'INVALID_STATUS', 'Welcome email only applies to approved members');
  }
  if (!member.email) {
    throw new AppError(400, 'MISSING_EMAIL', 'Member has no email address');
  }

  let existing;
  try {
    existing = await query(
      `SELECT * FROM email_deliveries
       WHERE member_id = $1 AND template_code = $2`,
      [memberId, WELCOME_TEMPLATE],
    );
  } catch (err) {
    if (isMissingEmailOutbox(err)) {
      const sent = await sendWelcomeDirect(member);
      return { welcomeEmail: null, retried: Boolean(sent.queued), reason: sent.reason };
    }
    throw err;
  }

  let delivery = existing.rows[0];

  if (delivery && delivery.status === 'sent') {
    return {
      welcomeEmail: mapAdminDelivery(delivery),
      retried: false,
      reason: 'already_sent',
    };
  }

  if (!delivery) {
    const enqueue = await enqueueWelcomeEmailOnApproval(memberId);
    const latest = await getWelcomeEmailDelivery(memberId);
    return { welcomeEmail: latest, retried: Boolean(enqueue.queued), reason: enqueue.reason };
  }

  if (delivery.attempt_count >= MAX_ATTEMPTS) {
    throw new AppError(
      400,
      'MAX_ATTEMPTS',
      `Welcome email exceeded max attempts (${MAX_ATTEMPTS})`,
    );
  }

  await query(
    `UPDATE email_deliveries
     SET status = 'pending',
         last_error = NULL,
         payload_snapshot = $2::jsonb,
         to_email = $3,
         updated_at = NOW()
     WHERE id = $1 AND status IN ('pending', 'failed')`,
    [delivery.id, JSON.stringify(buildWelcomePayload(member)), member.email],
  );

  const outcome = await attemptDelivery(delivery.id);
  const latest = await getWelcomeEmailDelivery(memberId);
  return {
    welcomeEmail: latest,
    retried: true,
    reason: outcome.ok ? 'accepted' : outcome.reason,
  };
}

/** Retry pending/failed outbox rows after SMTP recoveries or process restarts. */
async function retryFailedDeliveries({ limit = 20 } = {}) {
  try {
    const res = await query(
      `SELECT id
       FROM email_deliveries
       WHERE status IN ('pending', 'failed')
         AND attempt_count < $1
       ORDER BY created_at ASC
       LIMIT $2`,
      [MAX_ATTEMPTS, Math.min(Math.max(Number(limit) || 20, 1), 50)],
    );
    const outcomes = [];
    for (const row of res.rows) {
      outcomes.push(await attemptDelivery(row.id));
    }
    return { attempted: outcomes.length, outcomes };
  } catch (err) {
    if (isMissingEmailOutbox(err)) return { attempted: 0, outcomes: [] };
    throw err;
  }
}

/** True when approval should trigger the one-time welcome email. */
function shouldSendWelcomeOnApproval(previousStatus, nextStatus) {
  return (
    nextStatus === 'approved' &&
    (previousStatus === 'pending' || previousStatus === 'rejected')
  );
}

module.exports = {
  WELCOME_TEMPLATE,
  SIGNUP_TEMPLATE,
  MAX_ATTEMPTS,
  welcomeIdempotencyKey,
  signupIdempotencyKey,
  shouldSendWelcomeOnApproval,
  enqueueWelcomeEmailOnApproval,
  enqueueSignupReceivedEmail,
  attemptDelivery,
  retryWelcomeEmail,
  retryFailedDeliveries,
  getWelcomeEmailDelivery,
  resolveMembershipRoleLabel,
  buildWelcomePayload,
  mapAdminDelivery,
  setSyncDeliveryForTests,
};
