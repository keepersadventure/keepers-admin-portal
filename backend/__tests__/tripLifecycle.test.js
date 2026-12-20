const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  canTransitionTripStatus,
  tripStartPassed,
  registrationIsOpen,
  lifecyclePhase,
  canMemberCancelRegistration,
  canMarkAttendance,
  occupiedSeatCount,
} = require('../src/services/tripLifecycle');

describe('trip status transitions', () => {
  it('allows the published lifecycle and blocks historical rollback', () => {
    assert.equal(canTransitionTripStatus('draft', 'published'), true);
    assert.equal(canTransitionTripStatus('published', 'draft'), true);
    assert.equal(canTransitionTripStatus('published', 'completed'), true);
    assert.equal(canTransitionTripStatus('published', 'cancelled'), true);
    assert.equal(canTransitionTripStatus('completed', 'published'), false);
    assert.equal(canTransitionTripStatus('cancelled', 'published'), false);
    assert.equal(canTransitionTripStatus('draft', 'completed'), false);
    assert.equal(canTransitionTripStatus('completed', 'completed'), true);
  });
});

describe('trip start and registration window', () => {
  const trip = {
    status: 'published',
    trip_date: '2026-06-15',
    trip_time: '08:00:00',
    max_participants: 2,
  };

  it('treats a Dubai start time as passed once the clock reaches it', () => {
    const before = new Date('2026-06-15T03:59:00.000Z'); // 07:59 Dubai
    const atStart = new Date('2026-06-15T04:00:00.000Z'); // 08:00 Dubai
    assert.equal(tripStartPassed(trip, before), false);
    assert.equal(tripStartPassed(trip, atStart), true);
  });

  it('keeps a date-only trip open through the Dubai calendar day', () => {
    const dateOnly = { ...trip, trip_time: null };
    const afternoon = new Date('2026-06-15T12:00:00.000Z');
    const nextDay = new Date('2026-06-15T20:30:00.000Z'); // 00:30 next Dubai day
    assert.equal(tripStartPassed(dateOnly, afternoon), false);
    assert.equal(tripStartPassed(dateOnly, nextDay), true);
  });

  it('closes registration after start, cancel, completion, or an explicit close', () => {
    const before = new Date('2026-06-15T03:00:00.000Z');
    assert.equal(registrationIsOpen(trip, before), true);
    assert.equal(registrationIsOpen({ ...trip, registration_closed: true }, before), false);
    assert.equal(registrationIsOpen({ ...trip, status: 'completed' }, before), false);
    assert.equal(
      registrationIsOpen(trip, new Date('2026-06-15T05:00:00.000Z')),
      false,
    );
  });

  it('derives full, closed, and ongoing without new stored statuses', () => {
    const before = new Date('2026-06-15T03:00:00.000Z');
    assert.equal(lifecyclePhase(trip, { registeredCount: 1, pendingCount: 0 }, before), 'registration_open');
    assert.equal(lifecyclePhase(trip, { registeredCount: 1, pendingCount: 1 }, before), 'full');
    assert.equal(
      lifecyclePhase({ ...trip, registration_closed: true }, { registeredCount: 0 }, before),
      'registration_closed',
    );
    assert.equal(
      lifecyclePhase(trip, { registeredCount: 1 }, new Date('2026-06-15T05:00:00.000Z')),
      'ongoing',
    );
    assert.equal(occupiedSeatCount(2, 1), 3);
  });

  it('blocks member cancellation after the trip starts or leaves published', () => {
    const before = new Date('2026-06-15T03:00:00.000Z');
    assert.equal(canMemberCancelRegistration(trip, 'registered', before), true);
    assert.equal(
      canMemberCancelRegistration(trip, 'registered', new Date('2026-06-15T05:00:00.000Z')),
      false,
    );
    assert.equal(canMemberCancelRegistration({ ...trip, status: 'completed' }, 'registered', before), false);
    assert.equal(canMemberCancelRegistration(trip, 'cancelled', before), false);
  });

  it('allows attendance on the trip day, after start, or after completion, and never invents no-show', () => {
    const morning = new Date('2026-06-15T03:00:00.000Z');
    assert.equal(canMarkAttendance(trip, morning), true);
    assert.equal(canMarkAttendance({ ...trip, status: 'completed' }, morning), true);
    assert.equal(canMarkAttendance({ ...trip, status: 'draft' }, morning), false);
    assert.equal(canMarkAttendance({ ...trip, status: 'cancelled' }, morning), false);
    assert.equal(
      canMarkAttendance(trip, new Date('2026-06-10T03:00:00.000Z')),
      false,
    );
  });

  it('blocks every historical rollback and draft completion', () => {
    assert.equal(canTransitionTripStatus('cancelled', 'draft'), false);
    assert.equal(canTransitionTripStatus('cancelled', 'completed'), false);
    assert.equal(canTransitionTripStatus('completed', 'cancelled'), false);
    assert.equal(canTransitionTripStatus('completed', 'draft'), false);
    assert.equal(canTransitionTripStatus('draft', 'cancelled'), true);
    assert.equal(canTransitionTripStatus('published', 'published'), true);
  });
});
