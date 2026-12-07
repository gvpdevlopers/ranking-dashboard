# Application audit

Date: 4 December 2026

## Fixes

- Analytics now finds the preceding measurement for the same YouTube target even when another target was tracked in between. Records with no target identity are not compared as if they were the same video in the platform view.
- Removing and subsequently re-adding a target video through keyword settings reactivates the target. An intentionally paused target remains paused when an unrelated keyword field is edited.
- Overview trend choices identify their source and target video, so otherwise identical choices are distinguishable. Fixed stray separators and removed unreachable duplicate YouTube history code; the dedicated history page is retained.
- Corrected the HTML validation pattern for YouTube IDs, which modern Chrome rejected, and added a favicon to eliminate the missing-resource response.
- Added isolated database regression coverage for keyword CRUD, duplicate normalization, filtering, soft deactivation, re-added videos, manual validation and source preservation, plus a target-switch analytics regression.

## Verification

- Frontend production build and backend syntax checks passed. Both frontend and backend production dependency audits reported zero known vulnerabilities at the time of the audit.
- Backend suites passed for ranking calculations, workbook archive validation, import preview and idempotence, overview, analytics and CSV export, Search Console, YouTube, automation, and keyword/manual operations. Google and YouTube integration tests use simulated provider responses, not live credentials.
- A read-only comparison of the supplied workbook against the existing MongoDB records found 30 keywords and 2,639 eligible records, including 1,657 unknown values. There were zero missing records, mismatches, or duplicate groups. The 19 documented unassignable cells remain excluded. No production records were changed during this comparison.
- Browser smoke checks cover the 12 main routes at desktop and mobile viewport sizes. Interaction checks cover keyword creation, editing, search, activation/deactivation, manual entry and adding a bulk-entry row. This is not exhaustive verification of every button, filter, chart, and device.

## Outstanding verification and limitations

- Live Search Console and YouTube requests, actual quota exhaustion, real scheduled runs across days, production network controls, deployment, and backup/restore were not verified. The configured Google service-account file path does not exist; the YouTube API key is absent. Search Console property access must also be granted to the service account.
- The application has no built-in authentication or authorization. Before any public deployment, restrict access to both frontend and API through a trusted network or an authenticated HTTPS reverse proxy, as described in the README. The application should not yet be considered production-ready.
- Scheduler tests exercise scheduling logic, locks and simulated jobs, but do not substitute for an overnight check on the destination server. Jobs do not catch up after downtime.
- The overview trend is capped at 2,000 recent records; aggregate trends can span a YouTube target change. Use the video-specific history for a single target.
- A full manual interaction and accessibility review across supported browsers, device sizes and realistic large datasets remains outstanding. Import sessions are in-memory and production load, security and recovery testing remain necessary.
