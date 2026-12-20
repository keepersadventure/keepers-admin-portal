-- 035_trip_registration_closed.sql
-- Adds an explicit registration-closed flag without changing stored trip statuses.
-- Do NOT apply to production without explicit approval.
-- Safe to re-run: IF NOT EXISTS.

ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS registration_closed BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.trips.registration_closed IS
  'When true, a published trip stays visible but no new registrations or waitlist joins are accepted.';
