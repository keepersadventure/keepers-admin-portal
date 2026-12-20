# Trip Production Readiness

## Verdict

The trip lifecycle is consistent in code and covered by automated tests. It is ready for a staged production rollout after the migration below is approved and applied. It is not deployed.

## Required before production close-registration works

Apply, only with explicit approval:

`backend/migrations/035_trip_registration_closed.sql`

This adds `trips.registration_closed BOOLEAN NOT NULL DEFAULT FALSE`.

Until that column exists:

- ordinary trip reads continue to work
- close/reopen registration returns `503 MIGRATION_REQUIRED`
- public availability still closes at start and when seats are full

Do not apply this migration from this task. It has not been applied.

## Also required for rollout

1. Deploy API, admin portal, website, and a mobile build together so clients understand `lifecyclePhase`, `registrationOpen`, and `occupiedCount`.
2. Restart API processes after deploy so `POST /trips/:id/registration-closed` is loaded.
3. Mark genuinely finished published trips as completed. Past-dated published trips stay out of Upcoming, and they enter Past Adventures only after completion.
4. Confirm admin users with `trips.manage` understand that completed and cancelled trips are locked.

## Production safeguards already in code

- Server-side transition, capacity, cancel, attendance, and history locks
- Trip-row transactions for join and cancel
- Unique registration per member per trip
- Notification preference checks and idempotency keys
- Drafts hidden from members and from the public website
- Community share does not create registrations
- 21-level progression and Ranger / Pre-Ranger naming unchanged

## Remaining limitations

- Migration 035 is written and not applied
- Explicit close-registration is unavailable until that migration is applied
- No automated trip-reminder worker exists in this repository
- Mobile upcoming filters use the device clock; API rules use Asia/Dubai
- Exceptional historical correction is available on the API (`exceptionalCorrection`) and is audited. The admin UI does not currently expose that exceptional path, which keeps ordinary screens from rewriting history
- Admin authenticated UI was not browser-tested in this pass
- Mobile screens were unit-tested, not device-tested
- Concurrent last-seat behaviour is enforced by `FOR UPDATE` and unit/contract tests; a live two-client race was not executed against production data
- RLS is enabled on core tables, but trip mutations go through the Express API and service database role. Direct client access remains a separate hardening topic
- Local published trips from 11 and 13 Dec 2026 still need an admin completion decision. No trip or attendance data was fabricated

## Out of scope / unchanged

- GPS, convoy, academy, community feed behaviour beyond trip-share eligibility
- Production deploy
- Production data rewrites

## Recommended approval sequence

1. Review these six reports
2. Approve and apply migration 035 in a non-production database first
3. Smoke-test close registration, last-seat join, cancel-after-start, and completed-trip edit lock
4. Deploy API and web
5. Release the mobile build
6. Complete or cancel leftover past-dated published trips through the admin portal
