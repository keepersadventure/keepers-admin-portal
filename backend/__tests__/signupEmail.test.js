/**
 * Signup under-approval email — mock provider, no real sends.
 * Run: node --test __tests__/signupEmail.test.js
 */
const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');

const dbPath = path.resolve(__dirname, '../src/config/db.js');
const envPath = path.resolve(__dirname, '../src/config/env.js');
const providersPath = path.resolve(__dirname, '../src/email/providers/index.js');
const emailServicePath = path.resolve(__dirname, '../src/services/emailService.js');

const state = {
  members: new Map(),
  roles: new Map(),
  deliveries: new Map(),
  outboxMissing: false,
};

function resetState() {
  state.members.clear();
  state.roles.clear();
  state.deliveries.clear();
  state.outboxMissing = false;
}

function seedMember(overrides = {}) {
  const id = overrides.id || '11111111-1111-1111-1111-111111111111';
  const member = {
    id,
    first_name: overrides.firstName || 'Alex',
    last_name: overrides.lastName || 'Ranger',
    email: overrides.email === undefined ? 'alex@example.com' : overrides.email,
    membership_number: overrides.membershipNumber || null,
    status: overrides.status || 'pending',
    deleted_at: null,
  };
  state.members.set(id, member);
  state.roles.set(id, overrides.roles || [{ code: 'member' }]);
  return member;
}

require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: {
    query: async (sql, params = []) => {
      const s = String(sql);

      if (state.outboxMissing && s.includes('email_deliveries')) {
        const err = new Error('relation "email_deliveries" does not exist');
        err.code = '42P01';
        throw err;
      }

      if (s.includes('FROM member_profiles') && s.includes('SELECT id, first_name')) {
        const m = state.members.get(params[0]);
        return { rows: m ? [m] : [] };
      }

      if (s.includes('FROM user_roles') && s.includes('SELECT r.code')) {
        return { rows: state.roles.get(params[0]) || [] };
      }

      if (s.includes('INSERT INTO email_deliveries')) {
        const key = params[3];
        for (const row of state.deliveries.values()) {
          if (row.idempotency_key === key) return { rows: [] };
        }
        const id = `del-${state.deliveries.size + 1}`;
        const row = {
          id,
          member_id: params[0],
          template_code: params[1],
          to_email: params[2],
          status: 'pending',
          attempt_count: 0,
          provider: null,
          provider_message_id: null,
          last_error: null,
          idempotency_key: key,
          payload_snapshot: JSON.parse(params[4] || '{}'),
          sent_at: null,
          last_attempt_at: null,
        };
        state.deliveries.set(id, row);
        return { rows: [{ id, status: 'pending' }] };
      }

      if (s.includes('FROM email_deliveries') && s.includes('idempotency_key')) {
        for (const row of state.deliveries.values()) {
          if (row.idempotency_key === params[0]) return { rows: [row] };
        }
        return { rows: [] };
      }

      if (s.includes("SET status = 'sending'")) {
        const row = state.deliveries.get(params[0]);
        const maxAttempts = params[1];
        if (
          row &&
          ['pending', 'failed'].includes(row.status) &&
          row.attempt_count < maxAttempts
        ) {
          row.status = 'sending';
          row.attempt_count += 1;
          row.last_attempt_at = new Date().toISOString();
          row.last_error = null;
          return { rows: [{ ...row }] };
        }
        return { rows: [] };
      }

      if (s.includes("SET status = 'sent'")) {
        const row = state.deliveries.get(params[0]);
        if (row) {
          row.status = 'sent';
          row.provider = params[1];
          row.provider_message_id = params[2];
          row.last_error = null;
          row.sent_at = new Date().toISOString();
        }
        return { rows: [] };
      }

      if (s.includes("SET status = 'failed'")) {
        const row = state.deliveries.get(params[0]);
        if (row) {
          row.status = 'failed';
          row.last_error = params[1];
          if (params[2]) row.provider = params[2];
        }
        return { rows: [] };
      }

      if (s.includes('SELECT id, status FROM email_deliveries WHERE id')) {
        const row = state.deliveries.get(params[0]);
        return { rows: row ? [{ id: row.id, status: row.status }] : [] };
      }

      return { rows: [] };
    },
  },
};

const mockSent = [];
const mockProvider = {
  name: 'mock',
  async send(email) {
    mockSent.push(email);
    return {
      accepted: true,
      messageId: `mock-${mockSent.length}`,
      provider: 'mock',
      error: null,
    };
  },
};

require.cache[envPath] = {
  id: envPath,
  filename: envPath,
  loaded: true,
  exports: {
    env: {
      emailProvider: 'none',
      resendApiKey: null,
      emailFrom: 'Keepers Adventures <noreply@example.com>',
      emailReplyTo: null,
      emailLogoUrl: 'https://example.com/brand/logo-light.png',
      emailAppAccessUrl: 'keepers://home',
    },
  },
};

require.cache[providersPath] = {
  id: providersPath,
  filename: providersPath,
  loaded: true,
  exports: {
    getEmailProvider: () => mockProvider,
    setEmailProviderForTests: () => {},
    resetEmailProviderForTests: () => {},
  },
};

delete require.cache[emailServicePath];
const emailService = require('../src/services/emailService');
emailService.setSyncDeliveryForTests(true);

describe('signup under-approval email delivery (mock provider)', () => {
  beforeEach(() => {
    resetState();
    mockSent.length = 0;
  });

  it('sends the branded under-approval email while membership is pending', async () => {
    seedMember({ status: 'pending' });
    const result = await emailService.enqueueSignupReceivedEmail(
      '11111111-1111-1111-1111-111111111111',
    );
    assert.equal(result.queued, true);
    assert.equal(mockSent.length, 1);
    assert.match(mockSent[0].subject, /under approval/i);
    assert.match(mockSent[0].html, /Alex Ranger/);
    assert.match(mockSent[0].html, /logo-light\.png/);
    assert.match(mockSent[0].html, /under approval/i);
    const delivery = [...state.deliveries.values()][0];
    assert.equal(delivery.template_code, 'signup_received');
    assert.equal(delivery.status, 'sent');
  });

  it('does not send a welcome email on signup', async () => {
    seedMember({ status: 'pending' });
    await emailService.enqueueSignupReceivedEmail(
      '11111111-1111-1111-1111-111111111111',
    );
    assert.equal(mockSent.length, 1);
    assert.doesNotMatch(mockSent[0].subject, /^Welcome to Keepers Adventures$/);
  });

  it('sends the signup email directly when the outbox table is missing', async () => {
    seedMember({ status: 'pending' });
    state.outboxMissing = true;
    const result = await emailService.enqueueSignupReceivedEmail(
      '11111111-1111-1111-1111-111111111111',
    );
    assert.equal(result.queued, true);
    assert.equal(result.reason, 'sent_direct');
    assert.equal(mockSent.length, 1);
    assert.match(mockSent[0].subject, /under approval/i);
    assert.equal(state.deliveries.size, 0);
  });

  it('prevents duplicate signup emails when enqueue is retried', async () => {
    seedMember({ status: 'pending' });
    const id = '11111111-1111-1111-1111-111111111111';
    await emailService.enqueueSignupReceivedEmail(id);
    const second = await emailService.enqueueSignupReceivedEmail(id);
    assert.equal(second.reason, 'already_sent');
    assert.equal(mockSent.length, 1);
  });
});

describe('signup and welcome email wiring', () => {
  it('queues the under-approval email after signup and welcome after approval', () => {
    const authSource = fs.readFileSync(
      path.join(__dirname, '../src/services/authService.js'),
      'utf8',
    );
    const memberSource = fs.readFileSync(
      path.join(__dirname, '../src/services/memberService.js'),
      'utf8',
    );
    assert.match(authSource, /enqueueSignupReceivedEmail/);
    assert.match(memberSource, /enqueueWelcomeEmailOnApproval/);
    assert.match(memberSource, /shouldSendWelcomeOnApproval/);
  });
});
