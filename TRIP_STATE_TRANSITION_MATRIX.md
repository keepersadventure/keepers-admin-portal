# Trip State Transition Matrix

Stored statuses remain `draft | published | cancelled | completed`.

Registration Open, Registration Closed, Full, and Ongoing are derived phases of a published trip. They are not stored statuses.

## Allowed transitions

| From | To | Who | Extra rule |
| --- | --- | --- | --- |
| draft | published | trips.manage or trip organizer with manage_own | Notifies eligible members. Idempotent key `trip.status.published:{tripId}` |
| draft | cancelled | trips.manage or organizer | Reason optional |
| published | draft | trips.manage or organizer | Blocked while any `registered`, `pending`, or `waitlist` registration exists |
| published | cancelled | trips.manage or organizer | Notifies active registrants. Chat becomes read-only |
| published | completed | trips.manage or organizer | Notifies confirmed members. Does not invent attendance |
| cancelled | any | — | Terminal. Ordinary edits locked |
| completed | any | — | Terminal. Ordinary edits locked |

Same-status writes are treated as no-ops for the transition check.

## Rejected transitions

- `draft → completed`
- `completed → published`
- `completed → draft`
- `completed → cancelled`
- `cancelled → published`
- `cancelled → completed`
- `cancelled → draft`

API error: `409 INVALID_TRANSITION`.

## Derived phase changes (not stored)

| Event | Phase result |
| --- | --- |
| Publish a future trip with free seats | Registration Open |
| Occupied seats reach capacity | Full |
| Admin closes registration | Registration Closed |
| Start time passes | Ongoing. Registration closes automatically |
| Admin marks completed | Completed |
| Admin cancels | Cancelled |

Ongoing is time-derived. There is no “Mark ongoing” stored status, because that would duplicate the existing published state.

## Edit rules

| Trip state | Ordinary edit | Date/time change | Exceptional correction |
| --- | --- | --- | --- |
| draft | Allowed | Allowed | Not required |
| published, not started | Allowed | Allowed, notifies participants if the value actually changed | Not required |
| published, started | Non-schedule fields allowed | Blocked (`TRIP_STARTED`) | `exceptionalCorrection: true` and `trips.manage`, audited |
| completed | Locked (`TRIP_LOCKED`) | Locked | Same exceptional admin path |
| cancelled | Locked (`TRIP_LOCKED`) | Locked | Same exceptional admin path |

## Deletion

- Soft delete of a completed trip is rejected.
- Permanent delete of a completed or cancelled trip is rejected.
- Draft and unpublished published trips without historical lock may still be deleted by authorized admins.

## Unpublish

Published → draft is allowed only when no member holds an active registration or waitlist place. Otherwise the admin must close registration or cancel the trip.
