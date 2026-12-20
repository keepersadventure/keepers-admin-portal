const { query, withTransaction } = require('../config/db');
const { getAdminClient } = require('../config/supabase');
const { AppError } = require('../utils/AppError');
const { writeAudit } = require('./auditService');
const { createNotification } = require('./notificationService');
const { presets: cachePresets } = require('./cacheInvalidationService');
const {
  DELETED_FIRST_NAME,
  DELETED_LAST_NAME,
  scrubbedEmail,
  scrubbedUsername,
} = require('../utils/deletedIdentity');

const PERSONAL_BUCKETS = ['avatars', 'vehicles', 'documents'];
const USER_SCOPED_BUCKETS = ['avatars', 'vehicles', 'documents', 'gallery'];

function isMissingRelation(err) {
  const code = err && err.code;
  const msg = String((err && err.message) || '').toLowerCase();
  return code === '42P01' || msg.includes('does not exist');
}

async function safeQuery(sql, params = []) {
  try {
    return await query(sql, params);
  } catch (err) {
    if (isMissingRelation(err)) return { rows: [], rowCount: 0 };
    throw err;
  }
}

async function clientSafe(client, sql, params = []) {
  try {
    return await client.query(sql, params);
  } catch (err) {
    if (isMissingRelation(err)) return { rows: [], rowCount: 0 };
    throw err;
  }
}

async function upsertJob(memberId, meta = {}) {
  try {
    const existing = await query(
      `SELECT id, status, stage, attempts FROM account_deletion_jobs WHERE member_id = $1`,
      [memberId],
    );
    if (existing.rows[0]) {
      await query(
        `UPDATE account_deletion_jobs
         SET status = 'processing',
             attempts = attempts + 1,
             last_error = NULL,
             updated_at = NOW()
         WHERE member_id = $1`,
        [memberId],
      );
      return existing.rows[0];
    }
    const inserted = await query(
      `INSERT INTO account_deletion_jobs (
         member_id, requested_by, source, status, stage, attempts
       ) VALUES ($1, $2, $3, 'processing', 'started', 1)
       RETURNING id, status, stage, attempts`,
      [memberId, meta.requestedBy || null, meta.source || 'unknown'],
    );
    return inserted.rows[0] || null;
  } catch (err) {
    if (isMissingRelation(err)) return null;
    throw err;
  }
}

async function setJobStage(memberId, stage, extra = {}) {
  try {
    await query(
      `UPDATE account_deletion_jobs
       SET stage = $2,
           status = COALESCE($3, status),
           last_error = $4,
           completed_at = CASE WHEN $3 = 'completed' THEN NOW() ELSE completed_at END,
           updated_at = NOW()
       WHERE member_id = $1`,
      [memberId, stage, extra.status || null, extra.error || null],
    );
  } catch (err) {
    if (!isMissingRelation(err)) throw err;
  }
}

async function assertNotLastAdmin(memberId) {
  const roles = await query(
    `SELECT r.code
     FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = $1`,
    [memberId],
  );
  const codes = roles.rows.map((r) => r.code);
  if (!codes.includes('admin') && !codes.includes('super_admin')) return;
  const admins = await query(
    `SELECT COUNT(*)::int AS n
     FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     JOIN member_profiles mp ON mp.id = ur.user_id AND mp.deleted_at IS NULL
     WHERE r.code IN ('admin', 'super_admin')`,
  );
  if ((admins.rows[0] && admins.rows[0].n) <= 1) {
    throw new AppError(409, 'LAST_ADMIN', 'Cannot delete the last admin account');
  }
}

async function lockAndAnonymizeProfile(client, memberId) {
  const locked = await client.query(
    `SELECT id, deleted_at, email FROM member_profiles WHERE id = $1 FOR UPDATE`,
    [memberId],
  );
  if (!locked.rows[0]) {
    throw new AppError(404, 'NOT_FOUND', 'Member not found');
  }

  await client.query(
    `UPDATE member_profiles SET
       deleted_at = COALESCE(deleted_at, NOW()),
       status = 'suspended',
       email = $2,
       phone = NULL,
       avatar_url = NULL,
       first_name = $3,
       last_name = $4,
       username = $5,
       bio = NULL,
       nationality = NULL,
       gender = NULL,
       interests = '{}'::text[],
       homepage_preferences = '{}'::jsonb,
       membership_number = NULL,
       privacy_show_vehicle = FALSE,
       privacy_show_social = FALSE,
       approved_by = CASE WHEN approved_by = $1 THEN NULL ELSE approved_by END,
       rejected_by = CASE WHEN rejected_by = $1 THEN NULL ELSE rejected_by END,
       suspended_by = CASE WHEN suspended_by = $1 THEN NULL ELSE suspended_by END,
       updated_at = NOW()
     WHERE id = $1`,
    [
      memberId,
      scrubbedEmail(memberId),
      DELETED_FIRST_NAME,
      DELETED_LAST_NAME,
      scrubbedUsername(memberId),
    ],
  );

  return { alreadyDeleted: Boolean(locked.rows[0].deleted_at) };
}

async function clearActorForeignKeys(client, memberId) {
  const statements = [
    `UPDATE announcements SET created_by = NULL WHERE created_by = $1`,
    `UPDATE announcements SET updated_by = NULL WHERE updated_by = $1`,
    `UPDATE app_settings SET updated_by = NULL WHERE updated_by = $1`,
    `UPDATE audit_logs SET actor_id = NULL WHERE actor_id = $1`,
    `UPDATE documents SET updated_by = NULL WHERE updated_by = $1`,
    `UPDATE events SET created_by = NULL WHERE created_by = $1`,
    `UPDATE gallery_items SET created_by = NULL WHERE created_by = $1`,
    `UPDATE hero_slides SET created_by = NULL WHERE created_by = $1`,
    `UPDATE member_media SET uploaded_by = NULL WHERE uploaded_by = $1`,
    `UPDATE member_profiles SET approved_by = NULL WHERE approved_by = $1`,
    `UPDATE member_profiles SET rejected_by = NULL WHERE rejected_by = $1`,
    `UPDATE member_profiles SET suspended_by = NULL WHERE suspended_by = $1`,
    `UPDATE membership_history SET changed_by = NULL WHERE changed_by = $1`,
    `UPDATE membership_upgrade_requests SET reviewed_by = NULL WHERE reviewed_by = $1`,
    `UPDATE role_promotion_requests SET reviewed_by = NULL WHERE reviewed_by = $1`,
    `UPDATE sponsors SET created_by = NULL WHERE created_by = $1`,
    `UPDATE sponsors SET updated_by = NULL WHERE updated_by = $1`,
    `UPDATE trip_attendance SET marked_by = NULL WHERE marked_by = $1`,
    `UPDATE trip_media SET uploaded_by = NULL WHERE uploaded_by = $1`,
    `UPDATE trip_pre_marshall_assignments SET assigned_by = NULL WHERE assigned_by = $1`,
    `UPDATE trip_rating_history SET changed_by = NULL WHERE changed_by = $1`,
    `UPDATE trip_registrations SET reviewed_by = NULL WHERE reviewed_by = $1`,
    `UPDATE trips SET created_by = NULL WHERE created_by = $1`,
    `UPDATE trips SET updated_by = NULL WHERE updated_by = $1`,
    `UPDATE user_roles SET assigned_by = NULL WHERE assigned_by = $1`,
  ];
  for (const sql of statements) {
    await clientSafe(client, sql, [memberId]);
  }
}

async function processRelatedRecords(client, memberId) {
  await client.query(
    `UPDATE vehicles SET deleted_at = COALESCE(deleted_at, NOW()), image_url = NULL, vin = NULL, notes = NULL
     WHERE user_id = $1`,
    [memberId],
  );
  await client.query(`DELETE FROM social_links WHERE user_id = $1`, [memberId]);
  await client.query(`DELETE FROM emergency_contacts WHERE user_id = $1`, [memberId]);
  await client.query(`DELETE FROM notification_preferences WHERE user_id = $1`, [memberId]);
  await client.query(`DELETE FROM notifications WHERE user_id = $1`, [memberId]);
  await clientSafe(client, `DELETE FROM device_tokens WHERE user_id = $1`, [memberId]);
  await client.query(`DELETE FROM user_roles WHERE user_id = $1`, [memberId]);
  await client.query(
    `UPDATE member_media SET deleted_at = COALESCE(deleted_at, NOW())
     WHERE user_id = $1`,
    [memberId],
  );
  await client.query(
    `UPDATE membership_upgrade_requests
     SET status = 'withdrawn', updated_at = NOW()
     WHERE member_id = $1 AND status = 'pending'`,
    [memberId],
  );
  await clientSafe(
    client,
    `DELETE FROM trip_pre_marshall_assignments WHERE user_id = $1`,
    [memberId],
  );
  await clientSafe(client, `DELETE FROM email_deliveries WHERE member_id = $1`, [memberId]);
  await clientSafe(
    client,
    `UPDATE account_deletion_requests
     SET email = $2, updated_at = NOW()
     WHERE member_id = $1`,
    [memberId, scrubbedEmail(memberId)],
  );

  await clearActorForeignKeys(client, memberId);
  const tripResult = await cancelUpcomingRegistrations(client, memberId);
  await anonymizeCommunity(client, memberId);
  await anonymizeChat(client, memberId);
  await anonymizeMarketplace(client, memberId);
  return tripResult;
}

async function cancelUpcomingRegistrations(client, memberId) {
  const upcoming = await client.query(
    `SELECT tr.id, tr.trip_id, t.title, t.organizer_id, t.trip_date
     FROM trip_registrations tr
     JOIN trips t ON t.id = tr.trip_id AND t.deleted_at IS NULL
     WHERE tr.user_id = $1
       AND tr.status IN ('registered', 'waitlist', 'pending')
       AND t.status = 'published'
       AND (
         t.trip_date > (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Dubai')::date
         OR (
           t.trip_date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Dubai')::date
           AND (
             t.trip_time IS NULL
             OR t.trip_time > (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Dubai')::time
           )
         )
       )`,
    [memberId],
  );

  if (upcoming.rows.length) {
    await client.query(
      `UPDATE trip_registrations
       SET status = 'cancelled', cancelled_at = NOW(), updated_at = NOW()
       WHERE user_id = $1
         AND status IN ('registered', 'waitlist', 'pending')
         AND trip_id IN (
           SELECT id FROM trips
           WHERE deleted_at IS NULL
             AND status = 'published'
             AND (
               trip_date > (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Dubai')::date
               OR (
                 trip_date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Dubai')::date
                 AND (
                   trip_time IS NULL
                   OR trip_time > (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Dubai')::time
                 )
               )
             )
         )`,
      [memberId],
    );
  }

  const organized = await client.query(
    `SELECT id, title, trip_date
     FROM trips
     WHERE deleted_at IS NULL
       AND organizer_id = $1
       AND trip_date >= CURRENT_DATE
       AND status NOT IN ('completed', 'cancelled')`,
    [memberId],
  );

  return {
    cancelledRegistrations: upcoming.rows,
    upcomingOrganizedTrips: organized.rows,
  };
}

async function anonymizeCommunity(client, memberId) {
  await clientSafe(
    client,
    `DELETE FROM member_follows WHERE follower_id = $1 OR following_id = $1`,
    [memberId],
  );
  await clientSafe(client, `DELETE FROM community_bookmarks WHERE user_id = $1`, [memberId]);
  const reactions = await clientSafe(
    client,
    `DELETE FROM community_reactions WHERE user_id = $1 RETURNING post_id`,
    [memberId],
  );
  const postIds = [...new Set((reactions.rows || []).map((r) => r.post_id).filter(Boolean))];
  if (postIds.length) {
    await clientSafe(
      client,
      `UPDATE community_posts p
       SET like_count = (
         SELECT COUNT(*)::int FROM community_reactions r
         WHERE r.post_id = p.id AND r.reaction = 'like'
       )
       WHERE p.id = ANY($1::uuid[])`,
      [postIds],
    );
  }
}

async function anonymizeChat(client, memberId) {
  await clientSafe(
    client,
    `UPDATE conversation_participants
     SET is_active = FALSE, left_at = COALESCE(left_at, NOW())
     WHERE user_id = $1 AND is_active = TRUE`,
    [memberId],
  );
}

async function anonymizeMarketplace(client, memberId) {
  await clientSafe(
    client,
    `UPDATE marketplace_listings
     SET status = 'archived',
         contact_phone = NULL,
         show_contact_phone = FALSE,
         is_featured = FALSE,
         updated_at = NOW()
     WHERE seller_id = $1
       AND deleted_at IS NULL
       AND status IN ('draft', 'pending_review', 'published', 'rejected')`,
    [memberId],
  );
  await clientSafe(
    client,
    `UPDATE marketplace_listings
     SET deleted_at = COALESCE(deleted_at, NOW()),
         contact_phone = NULL,
         show_contact_phone = FALSE,
         updated_at = NOW()
     WHERE seller_id = $1 AND status = 'draft' AND deleted_at IS NULL`,
    [memberId],
  );
  await clientSafe(
    client,
    `UPDATE marketplace_listings
     SET contact_phone = NULL, show_contact_phone = FALSE, updated_at = NOW()
     WHERE seller_id = $1`,
    [memberId],
  );
  await clientSafe(client, `DELETE FROM marketplace_favourites WHERE user_id = $1`, [memberId]);
}

function pathFromPublicUrl(publicUrl, bucket) {
  if (!publicUrl || !bucket) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = String(publicUrl).indexOf(marker);
  if (idx === -1) {
    const signed = `/storage/v1/object/sign/${bucket}/`;
    const sidx = String(publicUrl).indexOf(signed);
    if (sidx === -1) return String(publicUrl).startsWith(`${bucket}/`) ? String(publicUrl) : null;
    return String(publicUrl)
      .slice(sidx + signed.length)
      .split('?')[0];
  }
  return String(publicUrl)
    .slice(idx + marker.length)
    .split('?')[0];
}

function collectGalleryUrls(rows, keys) {
  const urls = [];
  for (const row of rows || []) {
    for (const key of keys) {
      const value = row[key];
      if (!value) continue;
      if (Array.isArray(value)) {
        for (const item of value) {
          if (typeof item === 'string') urls.push(item);
          else if (item && item.url) urls.push(item.url);
        }
      } else {
        urls.push(value);
      }
    }
  }
  return urls;
}

async function listStoragePrefix(admin, bucket, prefix) {
  const paths = [];
  async function walk(current) {
    const listed = await admin.storage.from(bucket).list(current, { limit: 1000 });
    if (listed.error) throw listed.error;
    for (const item of listed.data || []) {
      const full = current ? `${current}/${item.name}` : item.name;
      const isFolder = !item.id && !item.metadata;
      if (isFolder) await walk(full);
      else paths.push(full);
    }
  }
  await walk(prefix);
  return paths;
}

async function retainedGalleryPaths(memberId) {
  const retained = new Set();
  const posts = await safeQuery(
    `SELECT m.media_url, m.thumb_url
     FROM community_post_media m
     JOIN community_posts p ON p.id = m.post_id
     WHERE p.author_id = $1 AND p.deleted_at IS NULL`,
    [memberId],
  );
  const listings = await safeQuery(
    `SELECT images_json FROM marketplace_listings WHERE seller_id = $1`,
    [memberId],
  );
  const urls = [
    ...collectGalleryUrls(posts.rows, ['media_url', 'thumb_url']),
    ...collectGalleryUrls(listings.rows, ['images_json']),
  ];
  for (const url of urls) {
    const path = pathFromPublicUrl(url, 'gallery') || (String(url).includes('/') ? String(url) : null);
    if (path) retained.add(path.replace(/^gallery\//, ''));
  }
  return retained;
}

async function cleanupStorage(memberId) {
  const admin = getAdminClient();
  if (!admin) return { storageFailed: true, removed: 0 };
  let storageFailed = false;
  let removed = 0;
  const retained = await retainedGalleryPaths(memberId);

  for (const bucket of USER_SCOPED_BUCKETS) {
    try {
      const paths = await listStoragePrefix(admin, bucket, memberId);
      const toRemove = paths.filter((p) => {
        if (bucket !== 'gallery') return true;
        return !retained.has(p) && !retained.has(`gallery/${p}`);
      });
      if (toRemove.length) {
        const { error } = await admin.storage.from(bucket).remove(toRemove);
        if (error) storageFailed = true;
        else removed += toRemove.length;
      }
    } catch {
      storageFailed = true;
    }
  }

  return { storageFailed, removed };
}

async function notifyTripStakeholders(memberId, tripResult) {
  for (const row of tripResult.cancelledRegistrations || []) {
    if (!row.organizer_id || row.organizer_id === memberId) continue;
    try {
      await createNotification({
        userId: row.organizer_id,
        type: 'trip',
        title: 'Registration cancelled',
        body: `A member cancelled their place on “${row.title}” after deleting their account.`,
        data: { tripId: row.trip_id, reason: 'member_deleted' },
      });
    } catch {
      // non-fatal
    }
  }

  if ((tripResult.upcomingOrganizedTrips || []).length) {
    const admins = await query(
      `SELECT DISTINCT ur.user_id
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
       JOIN member_profiles mp ON mp.id = ur.user_id AND mp.deleted_at IS NULL
       WHERE r.code IN ('admin', 'super_admin')`,
    );
    for (const trip of tripResult.upcomingOrganizedTrips) {
      for (const admin of admins.rows) {
        try {
          await createNotification({
            userId: admin.user_id,
            type: 'trip',
            title: 'Organizer account deleted',
            body: `The organizer of upcoming drive “${trip.title}” deleted their account. Review organizer assignment.`,
            data: { tripId: trip.id, reason: 'organizer_deleted' },
          });
        } catch {
          // non-fatal
        }
      }
    }
  }
}

function disconnectRealtime(memberId) {
  try {
    const { disconnectUserSockets } = require('../realtime/chatSocket');
    if (typeof disconnectUserSockets === 'function') disconnectUserSockets(memberId);
  } catch {
    // socket hub may be unavailable in tests
  }
}

async function revokeAuth(memberId) {
  const admin = getAdminClient();
  if (!admin) {
    throw new AppError(503, 'AUTH_NOT_CONFIGURED', 'Supabase Auth is not configured');
  }
  try {
    if (typeof admin.auth.admin.signOut === 'function') {
      await admin.auth.admin.signOut(memberId, 'global');
    }
  } catch {
    // deleteUser remains authoritative
  }
  const { error: deleteError } = await admin.auth.admin.deleteUser(memberId);
  if (deleteError) {
    const msg = String(deleteError.message || '').toLowerCase();
    const alreadyGone =
      msg.includes('not found') ||
      msg.includes('user not found') ||
      deleteError.status === 404 ||
      deleteError.code === 'user_not_found';
    if (!alreadyGone) {
      throw new AppError(500, 'DELETE_PARTIAL', 'Profile anonymized but Auth deletion failed');
    }
  }
}

/**
 * Centralized, idempotent account deletion.
 * Callers must authenticate and confirm before invoking this workflow.
 */
async function permanentlyDeleteAccount(memberId, req, meta = {}) {
  if (!memberId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Member id required');
  }

  const admin = getAdminClient();
  if (!admin) {
    throw new AppError(503, 'AUTH_NOT_CONFIGURED', 'Supabase Auth is not configured');
  }

  const profile = await query(`SELECT id, deleted_at FROM member_profiles WHERE id = $1`, [memberId]);
  if (!profile.rows[0]) {
    throw new AppError(404, 'NOT_FOUND', 'Member not found');
  }

  await upsertJob(memberId, meta);

  if (!profile.rows[0].deleted_at) {
    await assertNotLastAdmin(memberId);
  }

  let tripResult = { cancelledRegistrations: [], upcomingOrganizedTrips: [] };
  try {
    await withTransaction(async (client) => {
      await lockAndAnonymizeProfile(client, memberId);
      tripResult = await processRelatedRecords(client, memberId);
    });
    await setJobStage(memberId, 'anonymized');
  } catch (err) {
    await setJobStage(memberId, 'anonymize_failed', {
      status: 'failed',
      error: 'anonymize_failed',
    });
    throw err;
  }

  disconnectRealtime(memberId);

  const storage = await cleanupStorage(memberId);
  await setJobStage(memberId, storage.storageFailed ? 'storage_pending' : 'storage_cleaned');

  await writeAudit({
    actorId: meta.requestedBy || memberId,
    action: meta.source === 'admin_permanent_delete' ? 'member.permanent_delete' : 'member.delete_account',
    entityType: 'member_profiles',
    entityId: memberId,
    metadata: {
      source: meta.source || 'self_serve',
      requestId: meta.requestId || null,
      verificationMethod: meta.verificationMethod || null,
      cancelledUpcomingRegistrations: (tripResult.cancelledRegistrations || []).length,
      storageCleanupPending: Boolean(storage.storageFailed),
    },
    req,
  });

  try {
    await revokeAuth(memberId);
  } catch (err) {
    await setJobStage(memberId, 'auth_pending', { status: 'failed', error: 'auth_delete_failed' });
    throw err;
  }

  await notifyTripStakeholders(memberId, tripResult);
  await setJobStage(memberId, 'completed', { status: 'completed' });

  cachePresets.member('member.delete_account');
  cachePresets.trip('member.delete_account');

  return {
    message: 'Account deleted',
    id: memberId,
    permanentlyDeleted: true,
    storageCleanupPending: Boolean(storage.storageFailed),
  };
}

async function backfillDeletedAccounts(req) {
  const existing = await query(
    `SELECT id FROM member_profiles WHERE deleted_at IS NOT NULL ORDER BY deleted_at ASC`,
  );
  const results = [];
  for (const row of existing.rows) {
    try {
      const result = await permanentlyDeleteAccount(row.id, req, {
        source: 'backfill',
        requestedBy: null,
      });
      results.push({ id: row.id, ok: true, storageCleanupPending: result.storageCleanupPending });
    } catch (err) {
      results.push({ id: row.id, ok: false, code: err.code || 'BACKFILL_FAILED' });
    }
  }
  return { processed: results.length, results };
}

module.exports = {
  permanentlyDeleteAccount,
  backfillDeletedAccounts,
  cancelUpcomingRegistrations,
  cleanupStorage,
  pathFromPublicUrl,
  PERSONAL_BUCKETS,
};
