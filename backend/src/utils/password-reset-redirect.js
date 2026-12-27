const DEFAULT_PASSWORD_RESET_REDIRECT =
  'https://admin.keepersadventures.com/auth/mobile-reset';
const LIVE_ADMIN_HOST = 'admin.keepersadventures.com';

function isLocalHostname(hostname) {
  const host = String(hostname || '').toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

function parseUrl(value) {
  try {
    return new URL(String(value || '').trim());
  } catch {
    return null;
  }
}

function isLiveAdminResetUrl(value) {
  const parsed = parseUrl(value);
  if (!parsed) return false;
  return (
    parsed.protocol === 'https:' &&
    parsed.hostname === LIVE_ADMIN_HOST &&
    parsed.pathname.replace(/\/$/, '') === '/auth/mobile-reset'
  );
}

function configuredPasswordResetRedirect(configuredUrl, nodeEnv) {
  const configured = String(configuredUrl || '').trim() || DEFAULT_PASSWORD_RESET_REDIRECT;
  const parsed = parseUrl(configured);
  const isProd = String(nodeEnv || '').toLowerCase() === 'production';
  if (!parsed) return DEFAULT_PASSWORD_RESET_REDIRECT;
  if (isLiveAdminResetUrl(configured)) return DEFAULT_PASSWORD_RESET_REDIRECT;
  if (isProd || isLocalHostname(parsed.hostname) || parsed.hostname.endsWith('.vercel.app')) {
    return DEFAULT_PASSWORD_RESET_REDIRECT;
  }
  return configured;
}

/**
 * Email reset links must land on the live Admin Portal bridge.
 * Production always uses https://admin.keepersadventures.com/auth/mobile-reset,
 * even if an older app build still sends the retired Vercel URL.
 */
function resolvePasswordResetRedirect(requested, options = {}) {
  const fallback = configuredPasswordResetRedirect(
    options.configuredUrl,
    options.nodeEnv,
  );
  const isProd = String(options.nodeEnv || '').toLowerCase() === 'production';
  if (isProd || isLiveAdminResetUrl(fallback)) {
    return DEFAULT_PASSWORD_RESET_REDIRECT;
  }

  const candidate = String(requested || '').trim();
  if (!candidate) return fallback;

  const parsed = parseUrl(candidate);
  if (!parsed) return fallback;
  if (parsed.protocol === 'keepers:') return fallback;
  if (
    parsed.protocol === 'http:' &&
    isLocalHostname(parsed.hostname) &&
    parsed.pathname.replace(/\/$/, '') === '/auth/mobile-reset'
  ) {
    return candidate;
  }
  return fallback;
}

function applyPasswordResetRedirect(actionLink, redirectTo) {
  const parsed = parseUrl(actionLink);
  if (!parsed) return String(actionLink || '');
  parsed.searchParams.set('redirect_to', redirectTo);
  return parsed.toString();
}

module.exports = {
  DEFAULT_PASSWORD_RESET_REDIRECT,
  resolvePasswordResetRedirect,
  applyPasswordResetRedirect,
  configuredPasswordResetRedirect,
};
