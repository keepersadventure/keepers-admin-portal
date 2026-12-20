const TRIP_TIME_ZONE = 'Asia/Dubai';

const TRIP_STATUSES = Object.freeze(['draft', 'published', 'cancelled', 'completed']);

const TRIP_TRANSITIONS = Object.freeze({
  draft: Object.freeze(['published', 'cancelled']),
  published: Object.freeze(['draft', 'cancelled', 'completed']),
  cancelled: Object.freeze([]),
  completed: Object.freeze([]),
});

const ACTIVE_REGISTRATION_STATUSES = Object.freeze([
  'pending',
  'registered',
  'waitlist',
]);

function dubaiClock(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TRIP_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

function tripDateOnly(trip) {
  const raw = trip?.trip_date || trip?.date;
  if (!raw) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const text = String(raw).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

function tripTimeHm(trip) {
  const raw = trip?.trip_time || trip?.time;
  if (!raw) return null;
  const text = String(raw).trim().slice(0, 5);
  return /^\d{2}:\d{2}$/.test(text) ? text : null;
}

/**
 * A timed trip starts at date+time in Asia/Dubai.
 * A date-only trip stays open through that Dubai calendar day.
 */
function tripStartPassed(trip, now = new Date()) {
  const date = tripDateOnly(trip);
  if (!date) return false;
  const clock = dubaiClock(now);
  if (date < clock.date) return true;
  if (date > clock.date) return false;
  const time = tripTimeHm(trip);
  if (!time) return false;
  return clock.time >= time;
}

function canTransitionTripStatus(from, to) {
  if (!TRIP_STATUSES.includes(from) || !TRIP_STATUSES.includes(to)) return false;
  if (from === to) return true;
  return (TRIP_TRANSITIONS[from] || []).includes(to);
}

function isRegistrationClosedFlag(trip) {
  return trip?.registration_closed === true || trip?.registrationClosed === true;
}

function registrationIsOpen(trip, now = new Date()) {
  if (!trip || trip.status !== 'published') return false;
  if (isRegistrationClosedFlag(trip)) return false;
  if (tripStartPassed(trip, now)) return false;
  return true;
}

function occupiedSeatCount(registeredCount, pendingCount) {
  return Number(registeredCount || 0) + Number(pendingCount || 0);
}

function lifecyclePhase(trip, { registeredCount = 0, pendingCount = 0 } = {}, now = new Date()) {
  const status = trip?.status;
  if (status === 'draft') return 'draft';
  if (status === 'cancelled') return 'cancelled';
  if (status === 'completed') return 'completed';
  if (status !== 'published') return status || 'draft';
  if (tripStartPassed(trip, now)) return 'ongoing';
  if (isRegistrationClosedFlag(trip)) return 'registration_closed';
  const occupied = occupiedSeatCount(registeredCount, pendingCount);
  if (trip.max_participants != null && occupied >= Number(trip.max_participants)) {
    return 'full';
  }
  return 'registration_open';
}

function canMemberCancelRegistration(trip, registrationStatus, now = new Date()) {
  if (!ACTIVE_REGISTRATION_STATUSES.includes(registrationStatus)) return false;
  if (!trip || trip.status !== 'published') return false;
  if (tripStartPassed(trip, now)) return false;
  return true;
}

function canMarkAttendance(trip, now = new Date()) {
  if (!trip) return false;
  if (trip.status === 'completed') return true;
  if (trip.status === 'published' && tripStartPassed(trip, now)) return true;
  const date = tripDateOnly(trip);
  if (trip.status === 'published' && date && date === dubaiClock(now).date) return true;
  return false;
}

module.exports = {
  TRIP_TIME_ZONE,
  TRIP_STATUSES,
  TRIP_TRANSITIONS,
  ACTIVE_REGISTRATION_STATUSES,
  dubaiClock,
  tripDateOnly,
  tripStartPassed,
  canTransitionTripStatus,
  registrationIsOpen,
  occupiedSeatCount,
  lifecyclePhase,
  canMemberCancelRegistration,
  canMarkAttendance,
};
