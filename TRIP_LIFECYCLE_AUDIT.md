# Trip Lifecycle Audit

Date: 21 December 2026  
Scope: React Native app, Express API, Next.js admin portal, Supabase schema, notifications, community sharing, public website.

## Stored model (unchanged)

Trip statuses already in `trips.status`:

- `draft`
- `published`
- `cancelled`
- `completed`

Registration statuses already in `trip_registrations.status`:

- `pending`
- `registered` (member-facing: Confirmed)
- `waitlist`
- `cancelled`
- `rejected`

Attendance remains a separate record in `trip_attendance`:

- `early`, `on_time`, `late` (present)
- `absent` (explicit no-show equivalent)
- `excused`

No duplicate status columns were added for Full, Ongoing, or Registration Open. Those are derived. One additive flag was introduced for explicit close: `trips.registration_closed`.

## Derived lifecycle phases

| Phase | Rule |
| --- | --- |
| Draft | `status = draft` |
| Published / Upcoming | `status = published` and start has not passed |
| Registration Open | published, not explicitly closed, start not passed, occupied seats below capacity |
| Registration Closed | published and (`registration_closed` or start passed) |
| Full | published, start not passed, occupied seats (`registered + pending`) >= capacity |
| Ongoing | published and start passed (Asia/Dubai on the server; device local time in the mobile upcoming filters) |
| Completed | `status = completed` |
| Cancelled | `status = cancelled` |

A date-only trip stays open through that Dubai calendar day. A timed trip starts at date + time.

## Findings before the fix

1. `setTripStatus` allowed any jump, including `completed → published`.
2. `mapTrip` overwrote completed/cancelled client status with the member registration status.
3. Join only blocked `trip_date < CURRENT_DATE`, ignoring time and timezone.
4. Member cancel did not check trip status or start time.
5. Capacity display counted confirmed seats only; join already held pending seats.
6. Ordinary edits could change completed or cancelled trips.
7. Attendance had no trip-state window. No-show was not auto-inferred, which was correct and is preserved.
8. Draft trips were readable by any approved member.
9. My Trips had no Ongoing section. Started published trips could still look upcoming.
10. Website Past Adventures included past-dated published trips, not only completed trips.
11. Admin UI offered Publish/Cancel on terminal trips.
12. There was no explicit close-registration control.
13. Community share could attach unpublished trips. Share never created registrations.
14. Account deletion cancelled registrations using `CURRENT_DATE` and could leave historical rows exposed to timezone mismatch.

## What was preserved

- Existing stored statuses
- 21-level progression
- Ranger / Pre-Ranger terminology
- GPS, convoy, academy, and community modules
- Attendance remains independent of registration
- Historical registration and attendance rows are not rewritten by ordinary member or admin actions

## Enforcement location

Business rules now live in `backend/src/services/tripLifecycle.js` and are applied in `tripService.js`. Frontend conditions hide contradictory actions, and the API still rejects the same actions if a request is sent manually.

## Surfaces reviewed

- Mobile: `TripsScreen`, `TripDetailsScreen`, `tripPresentation`, `keepersApi`
- Admin: trip list and trip detail
- API: trip routes, join, cancel, review, attendance, public adventures
- Website: upcoming/past filters and Join Adventure deep link
- Community: trip share
- Notifications: publish, cancel, complete, schedule change, registration, waitlist promotion
