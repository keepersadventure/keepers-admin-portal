# Trip Registration Rules

Registration state is independent of trip state and independent of attendance.

## Registration statuses

| Status | Meaning |
| --- | --- |
| pending | Submitted, waiting for approval when `trip_join_requires_approval` is on |
| registered | Confirmed seat. This is not attendance |
| waitlist | No seat held. Used only when `trip_join_allow_waitlist` is on |
| cancelled | Member or admin cancelled |
| rejected | Admin/Ranger rejected a pending request |

There is no separate Attended or No Show registration status. Those live on `trip_attendance`.

## Who may register

A member may join only when all of the following are true:

- Account is approved
- Trip is published and not deleted
- Registration is not explicitly closed
- Trip start has not passed
- Membership rank and completed-trip minimum are met
- Safety briefing and emergency confirmation are accepted
- The member does not already have an active registration
- A seat is free, or waitlist is enabled

Join runs in a transaction that locks the trip row (`FOR UPDATE`) before counting seats.

## Capacity

Occupied seats = `registered + pending`.

Pending approvals hold a seat so two members cannot both take the last place while one is still pending.

If occupied seats are at capacity:

- waitlist enabled → new request becomes `waitlist`
- waitlist disabled → `409 TRIP_FULL`

Admin cannot lower capacity below current occupied seats (`CAPACITY_TOO_LOW`).

`UNIQUE (trip_id, user_id)` prevents duplicate rows. A cancelled or rejected row may be reused on a later join. A unique-violation race returns `ALREADY_REGISTERED`.

## Duplicate and retry behaviour

- Second join while pending/registered/waitlist → `ALREADY_REGISTERED`
- Repeated cancel after success → `Registration not found`
- Notification idempotency keys prevent duplicate join, review, cancel, publish, cancel-trip, and complete messages

## Cancellation

A member may cancel `pending`, `registered`, or `waitlist` only while:

- trip status is `published`
- start has not passed

Otherwise the API returns `409 CANCEL_CLOSED`.

Completed, cancelled, and started trips keep the historical registration row. Members cannot change it from My Trips or Trip Details.

When a seat-holding registration is cancelled and a place opens, the oldest waitlisted member is promoted inside the same transaction.

## Approval

- If approval is required, a successful join is `pending` unless the trip is full and waitlist is enabled.
- Rangers with manage_own may approve or reject pending registrations only.
- Global reviewers may set registered, waitlist, rejected, cancelled, or pending.
- Review is locked after the trip is completed or cancelled (`TRIP_LOCKED`).
- Approving into `registered` still enforces capacity.

## Attendance

Attendance may be marked only for `registered` members, and only:

- on the trip’s Dubai calendar day
- after start
- or after the trip is completed

Draft and cancelled trips cannot receive attendance.

No-show / absent is recorded only when an authorized marker chooses `absent`. The system does not infer no-show because a member failed to open the app.

On a completed trip, the first attendance mark is allowed. Changing an existing attendance row requires `exceptionalCorrection: true` and `trips.manage`. Every change is written to `trip_attendance_history`.

Confirmed registration without an attendance row stays unmarked. It is not treated as attended and not treated as absent.

## Account deletion

If a member is deleted:

- active registrations on published trips that have not started are cancelled, freeing seats
- registrations on started, completed, or cancelled trips are preserved as history

## Member cancel vs trip cancel

Member cancel changes the registration. Admin trip cancel changes the trip and notifies active registrants. Those are separate records.
