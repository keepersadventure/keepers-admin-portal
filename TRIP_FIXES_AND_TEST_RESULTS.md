# Trip Fixes and Test Results

## Code changes

### Backend

- Added `src/services/tripLifecycle.js` for Dubai start, transitions, registration window, capacity, cancel, and attendance window.
- `tripService.js`
  - completed/cancelled client status is preserved
  - drafts hidden unless manager, organizer, or existing registrant
  - transition checks and unpublish-with-registrations block
  - join uses `registrationIsOpen` and occupied seats
  - cancel locks the trip first and rejects late cancel
  - attendance window plus completed-trip rewrite lock
  - historical edit lock and started-trip date lock
  - schedule notifications only when values change
  - member join/cancel notifications with idempotency keys
  - completed/cancelled trips cannot be destroyed
- `POST /trips/:id/registration-closed`
- Public adventures: past = completed only; full uses pending + registered; started trips are unavailable to join
- Community share limited to published or completed trips
- Account deletion cancels only unstarted published registrations
- My Trips upcoming filter includes pending and uses the Dubai date

### Mobile

- My Trips: Upcoming, Ongoing, Completed, Cancelled, Other history
- Trip Details: cancel only when allowed; ongoing CTA; past/cancelled historical record; closed registration CTA
- Capacity and join use occupied seats

### Admin

- List/detail actions follow current publish status
- Close/reopen registration
- Completed/cancelled form locked
- Attendance rewrite locked after completion once a mark exists

### Website

- Join Adventure requires published, upcoming, open, and not started
- Past copy now describes completed drives only

## Tests run

| Suite | Result |
| --- | --- |
| Backend `npm test` | 280 passed, 0 failed |
| Mobile `npm test` | 33 suites, 116 passed, 0 failed |
| Admin frontend `npm test` | 29 passed, 0 failed |
| Website `npx tsc --noEmit` | Passed |
| Admin `npx tsc --noEmit` | Passed |

New regression coverage:

- `backend/__tests__/tripLifecycle.test.js`
- `backend/__tests__/tripLifecycleContracts.test.js`
- `keepers/__tests__/tripLifecyclePresentation.test.ts`
- `frontend/__tests__/tripLifecycleAdmin.test.mjs`

Account deletion mocks were updated for the new Dubai start window.

## Live checks

- Local API restarted and listening on port 4000
- `POST /api/trips/:id/registration-closed` returns 401 without a token, so the route is loaded
- `GET /api/public/adventures?scope=upcoming` returned no items. Local published trips are dated 11 and 13 Dec 2026, which is before 21 Dec 2026 Dubai, so they are correctly excluded from Upcoming
- `GET /api/public/adventures?scope=past` returned no items because those trips are still `published`, not `completed`
- Website `/adventures`, `/`, `/join/:id`, and a past-dated published adventure detail were opened in the browser
- Join page for the started published trip showed “This adventure is no longer open to join”
- Adventure detail hid Join Adventure
- Admin portal login page loaded. Authenticated trip screens were not exercised because no local admin session was available
- Mobile UI was not run on a device in this pass

## Not run

- Destructive concurrent join against production data
- Applying migration 035
- Deploy
