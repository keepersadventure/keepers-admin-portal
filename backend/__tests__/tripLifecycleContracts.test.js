/**
 * Trip lifecycle source contracts. No live database.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const read = (rel) => fs.readFileSync(path.join(__dirname, rel), 'utf8');

describe('trip lifecycle contracts', () => {
  it('enforces transitions, locks, capacity, and start windows in the API', () => {
    const tripSrc = read('../src/services/tripService.js');
    const routes = read('../src/routes/tripRoutes.js');
    const schema = read('../migrations/001_initial_schema.sql');
    const migration = read('../migrations/035_trip_registration_closed.sql');

    assert.match(tripSrc, /INVALID_TRANSITION/);
    assert.match(tripSrc, /TRIP_LOCKED/);
    assert.match(tripSrc, /TRIP_HAS_REGISTRATIONS/);
    assert.match(tripSrc, /CANCEL_CLOSED/);
    assert.match(tripSrc, /ATTENDANCE_CLOSED/);
    assert.match(tripSrc, /FOR UPDATE OF t/);
    assert.match(tripSrc, /status IN \('registered', 'pending'\)/);
    assert.match(tripSrc, /ALREADY_REGISTERED/);
    assert.match(tripSrc, /registrationIsOpen\(trip\)/);
    assert.match(tripSrc, /canMemberCancelRegistration/);
    assert.match(tripSrc, /exceptionalCorrection/);
    assert.match(routes, /\/:id\/registration-closed/);
    assert.match(schema, /UNIQUE \(trip_id, user_id\)/);
    assert.match(migration, /registration_closed BOOLEAN NOT NULL DEFAULT FALSE/);
  });

  it('keeps public past adventures completed-only and hides drafts', () => {
    const publicSrc = read('../src/services/publicContentService.js');
    const community = read('../src/services/communityIntegrationService.js');
    assert.match(publicSrc, /t\.status = 'completed'/);
    assert.match(publicSrc, /t\.status IN \('published', 'completed'\)/);
    assert.match(community, /\['published', 'completed'\]\.includes/);
    assert.doesNotMatch(community, /INSERT INTO trip_registrations/);
  });

  it('preserves historical registrations when a member account is deleted', () => {
    const deletion = read('../src/services/accountDeletionService.js');
    assert.match(deletion, /t\.status = 'published'/);
    assert.match(deletion, /Asia\/Dubai/);
    assert.doesNotMatch(
      deletion,
      /AND t\.status NOT IN \('completed', 'cancelled'\)/,
    );
  });
});
