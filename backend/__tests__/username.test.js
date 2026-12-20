const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  sanitizeUsername,
  usernameCandidate,
  usernameFromEmail,
} = require('../src/utils/username');

describe('username helpers', () => {
  it('sanitizes names into a valid handle', () => {
    assert.equal(sanitizeUsername('Ali Khan'), 'alikhan');
    assert.equal(sanitizeUsername('A'), 'akeeper');
  });

  it('builds numeric suffixes when a handle is reused', () => {
    assert.equal(usernameCandidate('ali.khan', 1), 'ali.khan');
    assert.equal(usernameCandidate('ali.khan', 2), 'ali.khan2');
  });

  it('derives a signup handle from email, not from personal names', () => {
    assert.equal(usernameFromEmail('Sam.Khan+club@example.com'), 'sam.khanclub');
  });
});
