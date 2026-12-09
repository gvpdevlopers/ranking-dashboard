# Ranking Dashboard

A MERN application for managing keywords, importing historical workbook positions, recording manual measurements, viewing analytics, and scheduling Google Search Console and YouTube Data API checks across India and the USA.

**Access control is external.** The application has no login, authorization, CSRF protection, or tenant isolation. Do not expose its frontend or API directly to the internet. Keep the API on loopback and protect the entire site, including `/api/`, with a private network or an HTTPS reverse proxy enforcing an IP allowlist and authentication. The example Nginx configuration is a starting point, not a security audit. Validate your own deployment and backups before production use.

## Prerequisites and installation

- Node.js 20 or later and npm (Node.js 22 was used for development).
- MongoDB, local or Atlas; a private database and a least-privilege database user.
- Google Search Console property access and service-account credentials for Google tracking; a YouTube Data API v3 key for YouTube tracking. The rest of the application can run without these credentials.

From the project root:

```sh
npm ci --prefix server
npm ci --prefix client
```

Copy `server/.env.example` to `server/.env`, then set `MONGODB_URI` and the variables below. Copy `client/.env.example` to `client/.env` only when overriding `/api`. Never put API keys in the frontend, repository, screenshots, or messages. Windows users can use forward slashes in credential file paths.

Start two terminals from the project root:

```sh
npm run dev:server
npm run dev:client
```

The Vite development server prints its URL and proxies `/api` to `http://127.0.0.1:5000`. The server listens on `127.0.0.1:5000` by default. Using the explicit IPv4 address prevents `localhost` from resolving to a different service on IPv6. Restart Vite after changing its configuration. `GET /api/health` shows database connectivity. Development can start without MongoDB; production requires `MONGODB_URI` and exits if the initial connection fails.

## Environment

`server/.env`:

| Variable | Meaning |
| --- | --- |
| `NODE_ENV` | Set to `production` on the server. |
| `PORT` | Backend port; default `5000`. |
| `HOST` | Backend bind interface; default `127.0.0.1`. Keep private. |
| `MONGODB_URI` | MongoDB connection string, including the intended database. Required in production. |
| `CLIENT_ORIGIN` | Allowed cross-origin frontend origin; default `http://localhost:5173`. Same-origin Nginx deployment does not require a cross-origin frontend. CORS is not authentication. |
| `GOOGLE_APPLICATION_CREDENTIALS` | Private server-side path to the service-account JSON file; alternatively configure application default credentials. |
| `GSC_SCHEDULER_ENABLED` | `false` disables the Search Console scheduler; otherwise enabled. Country settings also control runs. |
| `YOUTUBE_API_KEY` | Backend-only YouTube Data API v3 key. |
| `YOUTUBE_DAILY_SEARCH_LIMIT` | Local per-Pacific-day search request budget; default `100`. |
| `YOUTUBE_SCHEDULER_ENABLED` | `false` disables the YouTube scheduler; otherwise enabled. Country settings also control runs. |

`client/.env`: `VITE_API_BASE_URL` defaults to `/api` and is compiled into the frontend. Never use a `VITE_` variable for secrets. Do not log or share environment files or Google keys.

### MongoDB Atlas

Create an Atlas deployment and a database user with access only to the application's database. Add the server's outbound IP or a private network route to the Atlas project IP access list. Copy the driver connection string into `MONGODB_URI` with a database name and URL-encoded credentials where necessary. MongoDB requires an authorized database user and network access; see [Atlas connection instructions](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/) and [IP access list guidance](https://www.mongodb.com/docs/atlas/security/ip-access-list/). Do not use a public `0.0.0.0/0` access list as a substitute for network controls. Back up the database and test restore before deployment.

## Architecture and data

`client/src` contains React pages, the responsive shell, API clients, and shared utilities. `server` uses Express routes, controllers, Mongoose models, service modules, and the two existing node-cron schedulers. Models include keywords, ranking records, tracked videos, tracking configuration, jobs, import runs, and sync locks. Indexes initialize when the database connects, including a unique record key of keyword, platform, date, source, and metric type. The backend writes the calendar measurement date as UTC midnight; this is a date label rather than the job's execution time. Actual timestamps are UTC.

Sources remain distinct: `excel_import`, `manual`, `google_search_console`, and `youtube_api`. Metrics include exact website positions, Search Console `average_position`, fixed-target `video_rank`, and imported first-matching-channel `channel_video_rank`. Missing or unknown positions are never zero. Position movement is previous minus current, only when comparable numeric values exist. Search Console average position is not an exact live rank, is not included in rank buckets, and is impression-weighted for analytics aggregates. YouTube API relevance order is not a guarantee of personalized YouTube results.

Overview ranking lists choose the latest valid exact or video observation per active keyword and platform in the selected date range, breaking same-date ties in favor of manual, YouTube API and then imported data. Movement uses the previous available numeric observation from the same source and metric, and YouTube API records must also match the target video. Search Console average position never contributes to exact-rank bands or ranking lists. Unknown records are not zero; a not-found observation with a depth below 50 is not counted as outside the top 50. The Manual analytics view combines imported and manual observations, choosing manual when both exist for the same keyword, platform, date and measurement. Raw CSV exports retain the actual stored source and metric, and escape formula-like text.

## Importing the workbook

Open **Import / Export**, upload an `.xlsx` workbook, inspect the mapping and validation report, explicitly confirm measurement meanings and any eligible exclusions, then confirm the import. The four recognized sheets are `IND- GOOGLE`, `IND- YT`, `USA- GOOGLE`, and `USA- YT`. Blank cells are skipped; ambiguous `N/A` becomes `unknown`. Imports are insert-only for `excel_import`; conflicting records stop the import without overwriting the conflict, and a partial run may leave earlier successful writes. Repeating a matching import is idempotent. Sessions are in server memory for 30 minutes and do not survive restarts or work across backend processes.

The upload limit is 5 MB compressed, at most 1,000 archive entries, 25 MB per expanded entry, and 50 MB total expanded bytes. These are resource limits, not antivirus scanning. Keep uploads restricted to trusted users.

The original `Ranking Updates.xlsx` import contained 2,639 records, including 1,657 unknown values. Nineteen ambiguous or unassignable cells were explicitly excluded; see `docs/workbook-mapping-report.md` and `docs/last-import-summary.json`. To compare every eligible workbook cell with the configured database without changing records:

```sh
cd server
node scripts/verify-workbook.js /path/to/Ranking\ Updates.xlsx
```

## Google Search Console

Enable the Google Search Console API in Google Cloud. Create a service account, store its JSON key outside the repository, set `GOOGLE_APPLICATION_CREDENTIALS` on the backend, and grant the service-account email access to the Search Console property. A property owner must add it through Search Console settings. In **Automation → Search Console connection settings**, save the exact `sc-domain:example.com` or URL-prefix property (including the trailing slash), select enabled countries, and test the connection. Never paste credentials into the dashboard. The scheduler checks at 09:15 Asia/Kolkata each day (or Monday when a market is set to weekly). If the backend starts after the scheduled time and that day has not run, it performs a catch-up check. Each run refreshes the latest 14 finalized dates found within the previous 30 days; database locks and unique scheduled job keys prevent duplicate scheduled runs. The backend must remain online or restart for catch-up to run.

A sync checks active master keywords in enabled countries, including any platform-specific automation scope. It discovers finalized reporting dates within the last 30 days and refreshes the latest 14 available dates; older history is not backfilled. Google reports dates in Pacific time; its date label is stored at UTC midnight. Missing or omitted queries are no data, not ranking failures. Google may omit anonymized queries or truncate results. The existing uniqueness key does not contain property, so changing the property after Search Console history exists is blocked to prevent mixing properties.

## YouTube and automation

Enable YouTube Data API v3 and put the API key only in `server/.env`. In Automation settings, enter the YouTube channel IDs separately for India and USA. When a country has channel IDs, each eligible active keyword is searched once and the first result from any configured channel is recorded; the matching video may change between checks. With no channel IDs the legacy fixed-target mode remains available. The API requests up to 50 relevance-ordered results in the region. A target outside the selected depth is recorded as `not_found_within_depth` with no numeric position. Same-day checks are skipped for the same channel set or fixed target. A changed channel set or target after a check requires waiting until the next day; historic fixed-video records remain separate. Channel-mode comparisons require the same channel set, not the same video.

The Automation page configures platform enablement, daily or Monday-weekly frequency, keyword scope, and YouTube reporting depth from 1–50. The timezone is fixed at `Asia/Kolkata`; the Google scheduler runs at 09:15 and YouTube at 10:00. The backend must be running when a job is due; missed jobs are not replayed. MongoDB leases prevent overlapping service jobs and unique daily keys prevent duplicate scheduled runs. Manual reruns are supported; YouTube skips same-day checks and Search Console refreshes its finalized window. Job history records counts and sanitized errors.

YouTube requests and retries are logged without the key and consume the configured local budget, which resets at midnight Pacific time. The local counter cannot observe other applications using the same Google Cloud project. Google quota errors stop the run; transient errors receive limited retries. Check the actual project quotas in Google Cloud because they can change.

## Checks and verification

```sh
npm run check:server
npm run build
npm test --prefix server
npm run test:workbook --prefix server
npm run test:imports --prefix server
npm run test:overview --prefix server
npm run test:overview-metrics --prefix server
npm run test:overview-leaders --prefix server
npm run test:analytics --prefix server
npm run test:search-console --prefix server
npm run test:youtube --prefix server
npm run test:automation --prefix server
npm run test:keywords --prefix server
npm run test:tracker --prefix server
```

### Ranking Tracker

Open **Ranking Tracker**, choose a platform and a date range (up to 93 days), and select Manual or the platform's API source. Manual displays manually entered and imported historical records together, without changing their stored source. Where records overlap, a manual record is displayed first; if both YouTube manual measurement types overlap, the target-video measurement takes precedence. Other records remain in the database and are available through the existing platform history and analytics views. Editing an imported cell creates a separate manual record rather than changing the import. API measurements are read-only. Enter a positive integer, `NF` for not found within the configured depth, or `NC` for not checked. Blank cells do not create records. Paste rows or a tab-separated rectangle directly into the grid; the entire paste is validated before it is sent, and existing values require confirmation. Add dates by extending the range with **Add date**. The tracker shows up to 100 active keywords per page; use search or pagination for larger lists. On mobile, select one date at a time.

Each cell shows movement from the previous available numeric measurement for the same stored source and measurement type, including the latest eligible measurement before the visible range. YouTube API comparisons also require the same target video. The optional Compare control compares selected dates, the prior calendar day, or the prior available valid measurement. Missing values are not zero. Failed edits remain in the grid for retry; a conflicting external edit requires a reload before it can safely be saved. Bulk responses can contain per-cell errors, so successful cells are retained even when another cell fails.

The tracker uses `GET /api/rankings/grid` (platform, source, metricType, from, to, search, page and limit; `includeImports=true` combines imported history with manual measurements) and `POST /api/rankings/grid` for manual cell writes. Each write includes its expected prior manual record; stale writes are rejected rather than overwriting a concurrent change. The bulk request is not a database transaction: the response reports success or failure for each cell. Neither endpoint alters imported or API records.

Integration tests require a **disposable local MongoDB on port 27029**. Each creates and drops its own uniquely named test database; they do not use `server/.env`. Google and YouTube tests use simulated responses and do not verify real credentials. `test:workbook` optionally accepts a workbook path after `--`.

The Overview trend shows one selected keyword across the chosen platforms. Each line keeps its stored source, measurement type, and YouTube target separate; a dashed line distinguishes an additional series for the same platform. Top and low performers are the five best and weakest latest valid exact or video positions per keyword-platform pair within the selected period and configured depth. Their changes use the previous available compatible record, which may precede the selected period. Search Console average positions are available in the chart but are excluded from those ranking lists.

## Production deployment example

These steps prepare a restricted Linux deployment; they do not establish that your particular infrastructure or credentials have been verified.

1. Provision a Linux server, DNS name, HTTPS certificate, private application user, MongoDB Atlas access, tested backups, and a firewall. Place the project at `/srv/ranking-dashboard`. Install a supported Node.js release and PM2. Run the `npm ci` commands above and `npm run build`.
2. Create `/srv/ranking-dashboard/server/.env` readable only by the application user. Set `NODE_ENV=production`, `HOST=127.0.0.1`, `PORT=5000`, MongoDB, and any integration credentials. Place Google JSON keys outside the project with restricted file permissions. Keep the backend port closed to external traffic.
3. Use the single-process example `deploy/ecosystem.config.cjs`:

   ```sh
   pm2 start deploy/ecosystem.config.cjs
   pm2 save
   pm2 startup
   ```

   Run the command printed by `pm2 startup` as directed, then confirm the service returns after a reboot. Use `pm2 status` and `pm2 logs ranking-dashboard-api`. See [PM2 startup documentation](https://pm2.keymetrics.io/docs/usage/startup/). Run exactly one scheduler instance per deployment where possible; the shared database locks and unique scheduled job keys provide an additional guard. Import preview sessions are process-local, so multiple workers would require shared session storage or sticky routing.
4. Install Nginx and create an htpasswd file outside the web root, for example using `htpasswd -c /etc/nginx/ranking-dashboard.htpasswd admin`. Copy `deploy/nginx.example.conf` into your site's Nginx configuration. Replace the example hostname, certificate paths, document root, and documentation-only IP CIDR with your own trusted values. The example requires **both** the IP allowlist and password for the frontend and API. Obtain and renew a valid TLS certificate, run `nginx -t`, and reload Nginx. See [Nginx Basic Authentication](https://nginx.org/en/docs/http/ngx_http_auth_basic_module.html). Do not serve the site over unprotected HTTP.
5. Confirm the firewall cannot reach port 5000 from outside, test that unauthorized clients cannot access both `/` and `/api/`, and test import, backup/restore, health monitoring, scheduled job behavior, and real API access on the target infrastructure. Keep secrets out of CI logs and deploy artifacts.

## Known limitations

- Search Console access and YouTube API access must be tested with the actual credentials, property permissions, API enablement and quota; simulated tests cannot establish live access.
- No application login, roles, CSRF defenses, or audit-grade user attribution are implemented. External access controls are mandatory.
- The overview trend selector is bounded to 2,000 recent records; use filtered platform history and analytics for larger datasets. Analytics aggregates can span a change in target video; use video-specific history to inspect one target.
- Excel processing and preview sessions are memory-based; the above archive limits do not eliminate all resource-exhaustion risk from malicious or complex files.
- Scheduler jobs do not catch up after downtime. YouTube search quota can limit the number of daily targets and other consumers of the same Google project are not included in the local quota counter.
- Browser and deployment tests should be repeated on the actual supported devices and target environment. The production build may warn about a large JavaScript chunk.
