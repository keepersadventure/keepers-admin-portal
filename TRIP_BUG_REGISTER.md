# Trip Bug Register

| ID | Severity | Area | Bug | Status |
| --- | --- | --- | --- | --- |
| TL-01 | Critical | API | Any trip status could be written, including completed back to published | Fixed |
| TL-02 | Critical | API | Completed/cancelled trips exposed member registration as the client status, so past trips could show live actions | Fixed |
| TL-03 | Critical | API | Member cancel ignored start time and trip status | Fixed |
| TL-04 | High | API | Join used calendar date only and ignored start time / Dubai clock | Fixed |
| TL-05 | High | API + UI | Capacity display ignored pending seats | Fixed |
| TL-06 | High | API | Ordinary edits could change completed or cancelled trips | Fixed |
| TL-07 | High | API | Draft trips were readable by any approved member | Fixed |
| TL-08 | High | Mobile | My Trips had no Ongoing or Cancelled sections | Fixed |
| TL-09 | High | Mobile | Past trip details could still be treated as a live registration if status mapping failed | Fixed |
| TL-10 | High | Website | Past Adventures included past-dated published trips | Fixed |
| TL-11 | Medium | Admin | Publish/Cancel actions appeared on terminal trips | Fixed |
| TL-12 | Medium | API + Admin | No explicit close-registration control | Fixed in code. Requires unapplied migration 035 |
| TL-13 | Medium | Community | Unpublished trips could be shared | Fixed |
| TL-14 | Medium | API | Review locked registration before the trip, opposite of join/cancel lock order | Fixed |
| TL-15 | Medium | API | Schedule-update notifications fired even when values did not change, and had no idempotency key | Fixed |
| TL-16 | Medium | API | Completed-trip attendance could be rewritten without an exceptional admin path | Fixed |
| TL-17 | Medium | API | Date/time of a started published trip could be moved, returning it to upcoming | Fixed |
| TL-18 | Medium | API | Completed trips could be soft-deleted or permanently deleted | Fixed |
| TL-19 | Medium | Deletion | Account deletion cancelled upcoming registrations with `CURRENT_DATE` and did not preserve started-trip history by club clock | Fixed |
| TL-20 | Low | Mobile | Spots remaining ignored pending seats; closed registration was not a discovery status | Fixed |
| TL-21 | Low | Website | Join Adventure stayed available after start on the trip day | Fixed |
| TL-22 | Low | Website | Past copy said earlier published drives, which no longer matches completed-only archive | Fixed |
| TL-23 | Low | API | Joined-trip list omitted pending registrations | Fixed |
| TL-24 | Info | Ops | Local published trips dated 11 and 13 Dec 2026 are still `published`. They correctly dropped out of Upcoming because start passed. They will appear in Past Adventures only after an admin marks them completed | Open operational follow-up |
| TL-25 | Info | Product | No server-side trip reminder job exists in this codebase | Remaining limitation |
| TL-26 | Info | Time | Mobile upcoming filters still use device local time, matching existing tests. Server rules use Asia/Dubai | Remaining limitation |

## Edge cases

| Case | Result |
| --- | --- |
| Member registers, then trip fills | Existing registration stays. New joins waitlist or fail |
| Two members take the last seat | Trip row lock serializes the count. Second request waitlists or receives `TRIP_FULL` |
| Member cancels | Allowed only before start on a published trip |
| Admin cancels published trip | Members notified. Active registration actions hidden |
| Admin changes date before start | Allowed. Participants notified only if the value changed |
| Trip starts while details are open | Next refresh uses start-passed rules. Cancel and join disappear |
| Trip completed while app is open | Next refresh shows historical record |
| Old notification for completed trip | Trip details open in read-only historical mode |
| Deleted or unpublished trip | Members receive not found unless they already have a registration or manage the trip |
| Member deleted after registering | Future unstarted registrations cancelled. Historical rows kept |
| Registered but never attended | Attendance remains unmarked until an authorized marker records it |
| Attended but registration not rewritten | Attendance is stored separately. Registration stays `registered` |
| Admin edits completed trip | Ordinary save locked in UI and rejected by API |
| Member cancels after completion | API `CANCEL_CLOSED` |
| Repeated join/cancel | Unique constraint, status checks, and notification idempotency |
