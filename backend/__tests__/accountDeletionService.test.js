/**
 * Centralized account deletion lifecycle tests.
 * Run: node --test __tests__/accountDeletionService.test.js
 */
const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const dbPath = path.resolve(__dirname, '../src/config/db.js');
const supabasePath = path.resolve(__dirname, '../src/config/supabase.js');
const auditPath = path.resolve(__dirname, '../src/services/auditService.js');
const notificationPath = path.resolve(__dirname, '../src/services/notificationService.js');
const cachePath = path.resolve(__dirname, '../src/services/cacheInvalidationService.js');
const socketPath = path.resolve(__dirname, '../src/realtime/chatSocket.js');
const servicePath = path.resolve(__dirname, '../src/services/accountDeletionService.js');
const communityPath = path.resolve(__dirname, '../src/services/communityService.js');
const chatPath = path.resolve(__dirname, '../src/services/chatService.js');
const marketplacePath = path.resolve(__dirname, '../src/services/marketplaceService.js');
const memberPath = path.resolve(__dirname, '../src/services/memberService.js');
const authPath = path.resolve(__dirname, '../src/services/authService.js');
const middlewarePath = path.resolve(__dirname, '../src/middleware/auth.js');

const MEMBER_ID = '11111111-1111-1111-1111-111111111111';
const ADMIN_ID = '22222222-2222-2222-2222-222222222222';
const ORGANIZER_ID = '33333333-3333-3333-3333-333333333333';

let state;
let auditCalls;
let notifications;
let deleteUserCalls;
let signOutCalls;
let storageRemoves;
let disconnected;

function resetState() {
  state = {
    profile: {
      id: MEMBER_ID,
      deleted_at: null,
      email: 'member@example.com',
      first_name: 'Aisha',
      last_name: 'Khan',
    },
    roles: [{ code: 'member' }],
    adminCount: 2,
    upcomingRegs: [
      {
        id: 'reg-1',
        trip_id: 'trip-up',
        title: 'Desert Dawn',
        organizer_id: ORGANIZER_ID,
        trip_date: '2026-12-25',
      },
    ],
    historicalRegsKept: true,
    listings: [{ id: 'list-1', seller_id: MEMBER_ID, status: 'published' }],
    tokens: ['fcm-1'],
    follows: 1,
    job: null,
    authDeleteError: null,
    storageError: false,
  };
  auditCalls = [];
  notifications = [];
  deleteUserCalls = [];
  signOutCalls = [];
  storageRemoves = [];
  disconnected = [];
}

function sqlKind(sql) {
  return String(sql).replace(/\s+/g, ' ').trim();
}

function handleQuery(sql, params = []) {
  const text = sqlKind(sql);

  if (text.includes('FROM member_profiles WHERE id = $1') && text.includes('deleted_at')) {
    if (!state.profile || state.profile.id !== params[0]) return { rows: [] };
    return { rows: [{ id: state.profile.id, deleted_at: state.profile.deleted_at }] };
  }
  if (text.includes('FROM member_profiles WHERE id = $1 FOR UPDATE')) {
    return { rows: state.profile ? [{ ...state.profile }] : [] };
  }
  if (text.startsWith('SELECT r.code FROM user_roles')) {
    return { rows: state.roles };
  }
  if (text.includes("r.code IN ('admin', 'super_admin')") && text.includes('COUNT(*)')) {
    return { rows: [{ n: state.adminCount }] };
  }
  if (text.includes('FROM account_deletion_jobs')) {
    return { rows: state.job ? [state.job] : [] };
  }
  if (text.startsWith('INSERT INTO account_deletion_jobs')) {
    state.job = { id: 'job-1', status: 'processing', stage: 'started', attempts: 1 };
    return { rows: [state.job] };
  }
  if (text.startsWith('UPDATE account_deletion_jobs')) {
    if (state.job) {
      state.job.stage = params[1] || state.job.stage;
      if (params[2]) state.job.status = params[2];
    }
    return { rows: [] };
  }
  if (text.startsWith('UPDATE member_profiles SET') && text.includes("first_name")) {
    state.profile.deleted_at = state.profile.deleted_at || new Date().toISOString();
    state.profile.first_name = 'Deleted';
    state.profile.last_name = 'Member';
    state.profile.email = params[1];
    return { rows: [] };
  }
  if (text.includes('FROM trip_registrations tr') && text.includes("t.status = 'published'")) {
    return { rows: state.upcomingRegs };
  }
  if (text.startsWith('UPDATE trip_registrations') && text.includes("status = 'published'")) {
    state.upcomingRegs = [];
    return { rows: [] };
  }
  if (text.includes('FROM trips') && text.includes('organizer_id = $1')) {
    return { rows: [] };
  }
  if (text.startsWith('DELETE FROM community_reactions')) {
    return { rows: [] };
  }
  if (text.startsWith('DELETE FROM device_tokens')) {
    state.tokens = [];
    return { rows: [] };
  }
  if (text.startsWith('DELETE FROM member_follows')) {
    state.follows = 0;
    return { rows: [] };
  }
  if (text.startsWith('UPDATE marketplace_listings')) {
    state.listings = state.listings.map((l) => ({ ...l, status: 'archived' }));
    return { rows: [] };
  }
  if (text.includes('FROM community_post_media') || text.includes('FROM marketplace_listings WHERE seller_id')) {
    return { rows: [] };
  }
  if (text.includes("SELECT DISTINCT ur.user_id")) {
    return { rows: [{ user_id: ADMIN_ID }] };
  }
  return { rows: [], rowCount: 0 };
}

function stubDeps() {
  resetState();

  require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: {
      query: async (sql, params) => handleQuery(sql, params),
      withTransaction: async (fn) => fn({ query: async (sql, params) => handleQuery(sql, params) }),
    },
  };
  require.cache[supabasePath] = {
    id: supabasePath,
    filename: supabasePath,
    loaded: true,
    exports: {
      getAdminClient: () => ({
        auth: {
          admin: {
            signOut: async (id) => {
              signOutCalls.push(id);
            },
            deleteUser: async (id) => {
              deleteUserCalls.push(id);
              if (state.authDeleteError) return { error: state.authDeleteError };
              return { error: null };
            },
          },
        },
        storage: {
          from: () => ({
            list: async () => {
              if (state.storageError) return { data: null, error: { message: 'fail' } };
              return { data: [{ name: 'avatar.jpg', id: 'obj-1', metadata: { size: 10 } }] };
            },
            remove: async (paths) => {
              storageRemoves.push(paths);
              return { error: null };
            },
          }),
        },
      }),
      getAnonClient: () => null,
    },
  };
  require.cache[auditPath] = {
    id: auditPath,
    filename: auditPath,
    loaded: true,
    exports: {
      writeAudit: async (payload) => {
        auditCalls.push(payload);
      },
    },
  };
  require.cache[notificationPath] = {
    id: notificationPath,
    filename: notificationPath,
    loaded: true,
    exports: {
      createNotification: async (payload) => {
        notifications.push(payload);
      },
    },
  };
  require.cache[cachePath] = {
    id: cachePath,
    filename: cachePath,
    loaded: true,
    exports: {
      presets: { member() {}, trip() {} },
    },
  };
  require.cache[socketPath] = {
    id: socketPath,
    filename: socketPath,
    loaded: true,
    exports: {
      disconnectUserSockets: (id) => {
        disconnected.push(id);
      },
    },
  };

  delete require.cache[servicePath];
  delete require.cache[communityPath];
}

function loadService() {
  stubDeps();
  return require('../src/services/accountDeletionService');
}

describe('accountDeletionService', () => {
  beforeEach(() => {
    stubDeps();
  });

  it('anonymizes identity, cancels upcoming regs, unpublishes listings, and revokes auth', async () => {
    const service = loadService();
    const result = await service.permanentlyDeleteAccount(MEMBER_ID, null, {
      source: 'self_serve_password',
      requestedBy: MEMBER_ID,
    });

    assert.equal(result.permanentlyDeleted, true);
    assert.equal(state.profile.first_name, 'Deleted');
    assert.equal(state.profile.last_name, 'Member');
    assert.ok(state.profile.deleted_at);
    assert.equal(state.upcomingRegs.length, 0);
    assert.equal(state.listings[0].status, 'archived');
    assert.equal(state.tokens.length, 0);
    assert.equal(state.follows, 0);
    assert.equal(deleteUserCalls[0], MEMBER_ID);
    assert.equal(signOutCalls[0], MEMBER_ID);
    assert.equal(disconnected[0], MEMBER_ID);
    assert.equal(auditCalls[0].action, 'member.delete_account');
    assert.equal(auditCalls[0].metadata.cancelledUpcomingRegistrations, 1);
    assert.equal(notifications[0].userId, ORGANIZER_ID);
    assert.ok(storageRemoves.length > 0);
  });

  it('is idempotent when the same deletion is requested again', async () => {
    const service = loadService();
    await service.permanentlyDeleteAccount(MEMBER_ID, null, { source: 'self_serve_password' });
    const second = await service.permanentlyDeleteAccount(MEMBER_ID, null, {
      source: 'self_serve_password',
    });
    assert.equal(second.permanentlyDeleted, true);
    assert.equal(deleteUserCalls.length, 2);
  });

  it('keeps a failed auth deletion retryable after profile lock', async () => {
    const service = loadService();
    state.authDeleteError = { message: 'temporary auth outage', status: 500 };
    await assert.rejects(
      () => service.permanentlyDeleteAccount(MEMBER_ID, null, { source: 'self_serve_password' }),
      (err) => err.code === 'DELETE_PARTIAL',
    );
    assert.ok(state.profile.deleted_at);
    state.authDeleteError = null;
    const retry = await service.permanentlyDeleteAccount(MEMBER_ID, null, {
      source: 'self_serve_password',
    });
    assert.equal(retry.permanentlyDeleted, true);
  });

  it('blocks deleting the last admin account', async () => {
    const service = loadService();
    state.roles = [{ code: 'admin' }];
    state.adminCount = 1;
    await assert.rejects(
      () => service.permanentlyDeleteAccount(MEMBER_ID, null, { source: 'admin_permanent_delete' }),
      (err) => err.code === 'LAST_ADMIN',
    );
    assert.equal(state.profile.deleted_at, null);
  });
});

describe('deleted identity mapping contracts', () => {
  it('community authors fall back to Deleted Member without avatar', () => {
    const { mapAuthor } = require('../src/services/communityService');
    const mapped = mapAuthor({
      author_id: MEMBER_ID,
      first_name: 'Deleted',
      last_name: 'Member',
      username: 'deleted_11111111',
      avatar_url: 'https://example.com/a.jpg',
      author_deleted_at: '2026-01-01T00:00:00Z',
    });
    assert.equal(mapped.firstName, 'Deleted');
    assert.equal(mapped.lastName, 'Member');
    assert.equal(mapped.username, null);
    assert.equal(mapped.avatarUrl, null);
    assert.equal(mapped.deleted, true);
  });

  it('source wires every deletion entry point through the central service', () => {
    const auth = fs.readFileSync(authPath, 'utf8');
    const members = fs.readFileSync(memberPath, 'utf8');
    const requests = fs.readFileSync(
      path.resolve(__dirname, '../src/services/accountDeletionRequestService.js'),
      'utf8',
    );
    const middleware = fs.readFileSync(middlewarePath, 'utf8');
    const chat = fs.readFileSync(chatPath, 'utf8');
    const marketplace = fs.readFileSync(marketplacePath, 'utf8');
    const migration = fs.readFileSync(
      path.resolve(__dirname, '../migrations/034_account_deletion_lifecycle.sql'),
      'utf8',
    );

    assert.match(auth, /permanentlyDeleteAccount/);
    assert.match(members, /permanentlyDeleteAccount/);
    assert.match(requests, /executeAccountDeletion/);
    assert.match(middleware, /ACCOUNT_DELETED/);
    assert.match(chat, /anonymizedSender/);
    assert.match(marketplace, /seller_deleted_at/);
    assert.match(migration, /account_deletion_jobs/);
    assert.match(migration, /Deleted/);
    assert.match(migration, /DO NOT apply to production without explicit approval/);
  });
});
