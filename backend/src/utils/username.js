const USERNAME_MAX = 40;
const USERNAME_MIN = 3;

function sanitizeUsername(raw) {
  let value = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '');
  value = value.replace(/^[._]+/, '').replace(/[._]+$/, '');
  if (value.length < USERNAME_MIN) {
    value = `${value}keeper`;
  }
  if (value.length < USERNAME_MIN) {
    value = 'keeper';
  }
  return value.slice(0, USERNAME_MAX);
}

function usernameCandidate(base, attempt) {
  const clean = sanitizeUsername(base);
  if (!attempt || attempt <= 1) {
    return clean;
  }
  const suffix = String(attempt);
  return `${clean.slice(0, USERNAME_MAX - suffix.length)}${suffix}`;
}

function usernameFromEmail(email) {
  const local = String(email || '')
    .trim()
    .toLowerCase()
    .split('@')[0];
  return sanitizeUsername(local);
}

module.exports = {
  USERNAME_MAX,
  USERNAME_MIN,
  sanitizeUsername,
  usernameCandidate,
  usernameFromEmail,
};
