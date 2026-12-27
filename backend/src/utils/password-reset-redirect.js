const DEFAULT_PASSWORD_RESET_REDIRECT =
  'https://admin.keepersadventures.com/auth/mobile-reset';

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

function isHttpsBridgeUrl(value) {
  const parsed = parseUrl(value);
  if (!parsed) return false;
  if (parsed.protocol !== 'https:') return false;
  return parsed.pathname.replace(/\/$/, '') === '/auth/mobile-reset';
}

function configuredPasswordResetRedirect(configuredUrl, nodeEnv) {
  const configured = String(configuredUrl || '').trim() || DEFAULT_PASSWORD_RESET_REDIRECT;
  const parsed = parseUrl(configured);
  const isProd = String(nodeEnv || '').toLowerCase() === 'production';
  if (!parsed || (isProd && isLocalHostname(parsed.hostname))) {
    return DEFAULT_PASSWORD_RESET_REDIRECT;
  }
  return configured;
}

/**
 * Email reset links must land on the HTTPS bridge page.
 * Production never accepts localhost or custom-scheme redirects from the client.
 */
function resolvePasswordResetRedirect(requested, options = {}) {
  const fallback = configuredPasswordResetRedirect(
    options.configuredUrl,
    options.nodeEnv,
  );
  const candidate = String(requested || '').trim();
  if (!candidate) return fallback;

  const parsed = parseUrl(candidate);
  if (!parsed) return fallback;

  const isProd = String(options.nodeEnv || '').toLowerCase() === 'production';
  const fallbackIsPublicHttps = fallback.startsWith('https://');
  if ((isProd || fallbackIsPublicHttps) && isLocalHostname(parsed.hostname)) {
    return fallback;
  }
  if (parsed.protocol === 'keepers:') return fallback;
  if (candidate === fallback || isHttpsBridgeUrl(candidate)) return candidate;
  if (
    !isProd &&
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
