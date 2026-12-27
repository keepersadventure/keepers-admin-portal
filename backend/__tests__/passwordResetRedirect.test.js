const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  DEFAULT_PASSWORD_RESET_REDIRECT,
  resolvePasswordResetRedirect,
  applyPasswordResetRedirect,
} = require('../src/utils/password-reset-redirect');

describe('password reset redirect', () => {
  it('uses the production HTTPS bridge by default', () => {
    assert.equal(
      resolvePasswordResetRedirect('', { nodeEnv: 'production' }),
      DEFAULT_PASSWORD_RESET_REDIRECT,
    );
  });

  it('rejects localhost redirects in production', () => {
    assert.equal(
      resolvePasswordResetRedirect('http://localhost:3000', {
        nodeEnv: 'production',
        configuredUrl: 'http://localhost:3000',
      }),
      DEFAULT_PASSWORD_RESET_REDIRECT,
    );
  });

  it('keeps the live Admin Portal bridge URL', () => {
    assert.equal(
      resolvePasswordResetRedirect(DEFAULT_PASSWORD_RESET_REDIRECT, {
        nodeEnv: 'production',
      }),
      DEFAULT_PASSWORD_RESET_REDIRECT,
    );
  });

  it('rewrites the retired Vercel admin URL to the live domain', () => {
    assert.equal(
      resolvePasswordResetRedirect(
        'https://keepers-admin-portal.vercel.app/auth/mobile-reset',
        {
          nodeEnv: 'production',
          configuredUrl: 'https://keepers-admin-portal.vercel.app/auth/mobile-reset',
        },
      ),
      DEFAULT_PASSWORD_RESET_REDIRECT,
    );
  });

  it('rewrites a recovery action link to the safe bridge redirect', () => {
    const rewritten = applyPasswordResetRedirect(
      'https://example.supabase.co/auth/v1/verify?token=abc&type=recovery&redirect_to=http://localhost:3000',
      DEFAULT_PASSWORD_RESET_REDIRECT,
    );
    const parsed = new URL(rewritten);
    assert.equal(parsed.searchParams.get('redirect_to'), DEFAULT_PASSWORD_RESET_REDIRECT);
    assert.equal(parsed.searchParams.get('type'), 'recovery');
  });
});
