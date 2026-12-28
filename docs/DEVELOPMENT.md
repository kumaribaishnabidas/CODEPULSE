# Development guide

## Backend

Run from `services/api` after installing `requirements.txt`:

```bash
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Configure `DATABASE_URL`, `JWT_SECRET_KEY`, `ACCESS_TOKEN_MINUTES`, `REFRESH_TOKEN_DAYS`, and `CORS_ORIGINS`. Start local PostgreSQL and Redis with `docker compose up -d`; set `REDIS_URL=redis://localhost:6379/0` to enable shared rate limits across API workers and replicas. Without `REDIS_URL`, the API uses the documented per-process in-memory fallback. The settings loader uses the repository environment; if launching from a different working directory, export variables or copy the environment file into the API working directory.

## Web

Use Node.js 22 or newer for the web and mobile workspaces (the Vercel Connect SDK requires Node.js 22+). Run `npm install` from `apps/web`. Use `npm run test` for the Node built-in unit tests, `npm run typecheck` for TypeScript validation, `npm run build` for a production build, and `npm run dev` to start the development server. Set `NEXT_PUBLIC_API_URL` to the API base URL ending in `/api/v1`.

## Mobile

Run `npm install && npx expo start` from `apps/mobile`. On a physical device, set `EXPO_PUBLIC_API_URL` to your computer's LAN IP, not `localhost`.

## Current scope

Implemented foundation: account registration/login, JWT session endpoints, GitHub OAuth connection, encrypted credential storage, and public repository metadata synchronization. Live repository insights are now available for imported repositories. The dashboard requests commit counts for the previous 30 days, four consecutive seven-day commit-activity buckets, open and recently merged pull-request counts, open issue counts, and the latest five commits, pull requests, and issues directly from GitHub. These are repository activity indicators, not code-quality scores or individual productivity ratings. No sample metrics are displayed.

## GitHub integration

Create a GitHub OAuth App at https://github.com/settings/developers. Set its callback URL to:

`http://localhost:8000/api/v1/integrations/github/callback`

Configure `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL`, `FRONTEND_URL`, and a generated Fernet `TOKEN_ENCRYPTION_KEY` in the backend environment. The initial integration requests only `read:user` and `user:email`; it synchronizes public repositories only and does not request private-repository or write access.

Authenticated endpoints:

- `GET /api/v1/integrations/github/connect` — creates a persisted, expiring one-time nonce and returns the GitHub authorization URL.
- `GET /api/v1/integrations/github/callback` — validates signed, time-limited state, atomically consumes its nonce once across API workers, exchanges the code, and stores the encrypted token.
- `GET /api/v1/integrations/github/status` — reports connection status.
- `POST /api/v1/integrations/github/repositories/sync` — imports the connected account's public repositories. Sync reads at most 1,000 repositories per request and returns HTTP 422 rather than silently reporting a complete sync when the safety cap is reached; GitHub primary and secondary API throttling is surfaced as retryable HTTP 429.
- `GET /api/v1/integrations/github/repositories` — lists repositories imported for the current CODEPULSE user.
- `GET /api/v1/repositories/{repository_id}/insights` — returns live commit, pull-request, issue counts and recent activity for a repository owned by the authenticated user.
- `GET /api/v1/repositories/{repository_id}/code-quality` — performs bounded static inspection of eligible source files on the repository default branch.
- `DELETE /api/v1/integrations/github/disconnect` — removes the connection and imported repository records.

Apply schema changes with `alembic upgrade head` from `services/api`. Migration `0005_github_oauth_states` creates the shared nonce store; expired state records are pruned when a new OAuth flow starts. A callback with a missing, expired, mismatched, or previously consumed nonce is rejected before any GitHub token exchange. Never expose the GitHub token to the browser or mobile client.


## Repository insights

The insights endpoint uses GitHub's commit search, issue search, commits, pulls, and issues APIs. Each successful refresh persists a timestamped repository snapshot containing the four headline metrics and four weekly commit buckets. The authenticated `GET /api/v1/repositories/{repository_id}/snapshots?limit=20` endpoint returns the newest snapshots for that repository, scoped to the signed-in user; `limit` is between 1 and 100. Snapshot records are deleted when their parent repository or user is deleted. Counts cover the 30-day period where indicated, weekly commit activity uses four non-overlapping seven-day GitHub commit-search buckets, and recent activity lists are capped at five items. Snapshots are only recorded after GitHub returns a complete successful insights response; failed refreshes do not create records or replace prior results. Apply migration `0003_repository_snapshots` with `alembic upgrade head` before deploying this change.


## Static source inspection

The code-quality endpoint reads GitHub's recursive repository tree and selected Git blobs without executing repository code. It inspects up to 80 source files (Python, JavaScript, JSX, TypeScript, TSX), each no larger than 256 KB, and excludes common dependency/build directories. It reports source lines, long files, TODO/FIXME/XXX markers, per-file detected function counts and average/maximum function lengths, Python syntax parse errors, and AST-based Python decision-point complexity. JavaScript/TypeScript detection blanks comments and quoted literals, balances braces for common `function` declarations and block-bodied arrow functions, and counts concise arrow expressions using a one-line estimate. This improves on line-pattern matching but remains a lightweight heuristic: it is not a complete JavaScript/TypeScript parser, can miss method shorthand and complex syntax, and does not calculate JavaScript/TypeScript cyclomatic complexity. The dashboard also shows a deterministic maintenance-signal index (0–100), explicitly labeled as a heuristic rather than an industry-standard grade. It starts at 100 and subtracts capped, weighted penalties for: files over 500 lines (weight 15; full penalty at 25% of sampled files), detected functions over 50 lines (weight 25; full penalty at 25% of detected functions), TODO/FIXME/XXX density (weight 10; full penalty at 10 markers per 1,000 lines), Python syntax-error files (weight 25; full penalty at 20% of sampled Python files), and average Python decision-point complexity (weight 25; full penalty at an average of 10). The active weights are normalized to 100 when a factor is not applicable; Python-only factors are omitted when no Python files/functions are present. Score bands are Strong (85–100), Moderate (70–84), Needs attention (50–69), and High attention (0–49). No score is produced when no eligible source file can be analyzed. The breakdown displays each observed value, weight, penalty, and threshold. The API also returns deterministic, factor-specific recommendations only when a measured factor has a non-zero penalty; each recommendation includes a priority, suggested next action, a caveat to prevent treating a heuristic as a confirmed defect, and up to five matching source-file paths when the inspected data can identify them. Complexity recommendations identify Python files with a maximum function complexity of at least 10. Recommendations are triage guidance, not automatic code changes. This index is a bounded triage aid, not a full linter, security audit, or definitive maintainability score; JavaScript/TypeScript function counts are heuristic and can affect the long-function factor. GitHub API limits and inaccessible files are surfaced as errors; no sample metrics are substituted.


## Mobile dashboard

The Expo dashboard uses the signed-in user's stored access token to retrieve the current user, imported repositories, live repository activity, and bounded source-quality indicators. GitHub OAuth connection and repository synchronization are currently managed through the web integration settings; the mobile app does not request or store GitHub OAuth credentials. Configure `EXPO_PUBLIC_API_URL` to the API base URL ending in `/api/v1` (use the development machine's LAN address on a physical device). Run `npm install && npm run typecheck` from `apps/mobile`.


## Contribution and collaboration analytics

The authenticated endpoint `GET /api/v1/repositories/{repository_id}/contributions` aggregates GitHub REST API events over a 90-day window. It reports contributor commit counts, authored and merged pull requests, review counts, weekly commit totals, average first-review latency, and average merge duration.

The endpoint is deliberately bounded: up to 100 commits, 50 recently updated pull requests, and review details for at most 15 pull requests. Weekly commit buckets are derived from the returned dated commits; the web dashboard summarizes those buckets without filling missing weeks or extrapolating activity. When the 100-commit cap is reached, the UI explicitly warns that trend totals may under-represent activity. The response includes sampling flags and methodology notes. These are observable event counts and workflow timings, not measures of individual productivity, effort, skill, or code quality. GitHub OAuth remains read-only for repository metadata and activity.


## Repository attention queue

The authenticated endpoint `GET /api/v1/repositories/{repository_id}/work-queue` inspects open GitHub pull requests and issues and groups them into triage queues: stale pull requests (7+ days since update), pull requests with requested reviewers, draft pull requests, stale issues (14+ days since update), and unassigned issues.

The endpoint inspects up to 50 open pull requests and 50 open issues, requesting the least recently updated items first so older work is prioritized. A queue can overlap another queue. Staleness uses GitHub's `updated_at` timestamp, not creation time. The response exposes sample limits and methodology notes; this is a maintenance aid, not a contributor performance rating. The web queue supports local text search across titles, authors, issue/PR numbers, assignees, labels and requested reviewers, plus category filters for stale work, review requests, drafts and unassigned issues. These filters operate only on the returned sample and preserve overlapping queues. The overview separates distinct flagged pull requests from distinct flagged issues. Each type is deduplicated by its GitHub number across its own queues, so a PR that is stale and awaiting review is counted once, and an issue that is stale and unassigned is counted once. The combined distinct total is the sum of those two type-specific counts.

## GitHub App via Vercel Connect

The web app has server-only routes at `GET` and `POST /connect/github/repositories`. Both validate the caller's CODEPULSE access token with FastAPI `/api/v1/auth/me` and request a short-lived GitHub installation token with `getToken('github/killer', { subject: { type: 'app' } })`. GET returns public repository metadata only, paginating through up to 1,000 repositories per request. POST accepts 1–100 selected numeric repository IDs and forwards the installation token server-to-server to the authenticated API import endpoint. The API independently verifies each ID against the GitHub installation repository list, rejects private or unavailable repositories, and upserts metadata into the signed-in user's existing repository workspace. GitHub primary and secondary API throttling is surfaced as retryable HTTP 429 responses; the installation listing validates response structure before accepting repository metadata. Re-importing a repository updates its metadata instead of creating a duplicate. The installation token is never returned to the browser or written to logs or persistent storage.

Before using this feature:

1. Create or verify the Vercel Connect GitHub connector with the exact UID `github/killer`.
2. Install/authorize its GitHub App for the repositories CODEPULSE should be able to read. Grant only the repository metadata read permission needed for listing repositories.
3. Attach `github/killer` to the CODEPULSE Vercel project for each environment that should use it (at minimum Production; attach Preview separately if needed).
4. For local development, link the local web project with `vercel link` and pull the development OIDC token with `vercel env pull`. The local token expires; pull it again if Connect authentication fails.
5. Deploy the web app to Vercel. The SDK reads the deployment's `VERCEL_OIDC_TOKEN` automatically.

The GitHub App installation integration is distinct from personal GitHub OAuth: the former acts as CODEPULSE (`subject: app`) and imports only public repositories available to the installation into the current user's workspace, while the latter imports public repositories belonging to an individual signed-in GitHub account. Both paths are metadata/activity read-only; CODEPULSE does not write to GitHub repositories. Public App-imported repositories can use GitHub's anonymous read-only REST endpoints for insights, source inspection, contribution analytics, and work queues when the user has not connected personal OAuth. Anonymous GitHub API rate limits are lower; linking a personal GitHub account provides authenticated API access. Private repositories still require a user-linked OAuth connection and are not importable through the current App-import flow.

Do not add GitHub installation tokens or Vercel OIDC tokens to source control, browser storage, API responses, or application logs.

## Account profile management

The authenticated account endpoints include:

- `GET /api/v1/auth/me` — returns the signed-in user's public profile fields.
- `PATCH /api/v1/auth/me` — updates the signed-in user's display name.

The update endpoint requires a valid access token, trims and validates the display name, rejects empty or unsupported fields, and returns only public profile data. It does not accept email, password, account ID, or activation-state changes. Email remains read-only until a separate verification flow is implemented; this avoids allowing an unverified address to replace the account identity. No database migration is required because the existing `full_name` column supports this update. The web profile page uses this endpoint and reports save success or API validation errors.


## Repository language engineering profiles

The code-quality response includes `language_profiles`, an aggregation of the inspected source-file reports grouped by file extension. Each language profile reports analyzed file count, total source lines, detected functions, long functions, long files, and TODO/FIXME/XXX markers. Profiles are ordered by total source lines, descending, with a stable language-name tie-breaker.

These values describe the bounded source sample (up to 80 eligible files, 256 KB per file); they are not extrapolated to uninspected files and are not quality rankings. JavaScript/TypeScript function counts and lengths remain heuristic. The dashboard's Language footprint table is intended to show the composition of the inspected repository sample alongside, not as a replacement for, the maintenance-signal index and per-file findings.


## Source-quality history

Successful `GET /api/v1/repositories/{repository_id}/code-quality` analyses are persisted as source-quality snapshots. The history endpoint is `GET /api/v1/repositories/{repository_id}/code-quality/snapshots?limit=12` (limit 1–100), scoped to the authenticated user and repository. Each record stores the analysis timestamp, summary metrics, maintenance-signal index and language profiles; it does not duplicate full per-file source reports.

The dashboard compares the two newest successful snapshots for the maintenance index, source lines, detected and long functions, TODO markers, and average Python complexity. A first snapshot is recorded only after a successful full source inspection. To prevent unbounded database growth, each repository retains at most the newest 100 activity snapshots and 100 source-quality snapshots per user; older records are pruned transactionally when a new successful snapshot is saved. Both history panels provide CSV exports of the currently loaded records. The exporter quotes commas, quotes, and line breaks and prefixes spreadsheet-formula-like text cells (including values preceded by whitespace) to reduce CSV formula-injection risk; numeric values remain numeric. Historical records are not backfilled, and comparisons can be affected by the bounded 80-file inspection sample and changes to repository contents or default branch.

Apply the new migration before deploying the API:

```bash
cd services/api
alembic upgrade head
```

Migration `0004_source_quality_snapshots` creates the user- and repository-scoped history table and its lookup indexes. Existing repository activity snapshots are unchanged.

## Contribution analytics export

The web dashboard provides a CSV export for the currently loaded contribution analytics response. The export contains collaboration summary metrics, weekly commit buckets, contributor-level commit / pull-request / review counts, and the API sampling-scope indicators. It exports only the returned sample; it does not imply complete repository history when GitHub API sample limits apply. CSV cells are serialized through the shared spreadsheet-formula-safe serializer, including protection for formula-like text with leading whitespace. The export is generated in the browser and does not upload analytics data to another service.

The repository attention queue also supports a CSV export of the returned queue entries. Each row identifies the queue, issue / pull-request number, title, author, assignees, labels, age, requested reviewers, and GitHub URL. Items that occur in multiple queues intentionally appear once per queue so the export preserves the reason each item was flagged. Exported rows reflect the API's bounded sample and are not a complete inventory when the queue sampling warning is active. The same formula-safe CSV serializer is used; export generation stays in the browser.
The attention-queue export row mapping is covered by Node unit tests, including overlapping queue membership, empty exports, and malformed group rejection. CSV serialization itself is covered separately by the shared serializer tests.

## Snapshot history controls

The repository activity history supports rolling 7-, 30-, and 90-day filters plus an all-time view and newest-first / oldest-first ordering. The visible table and its CSV export use the same filtered, sorted records. Invalid and future-dated capture timestamps are excluded from the view; the underlying API history is unchanged. Filtering is client-side over the 12 snapshots currently requested by the dashboard, so it does not imply that older server-side records are loaded. The comparison cards use the two newest snapshots inside the selected period, regardless of the table's sort direction, so the displayed delta follows the active date filter.

Source-quality history uses the same rolling 7-, 30-, and 90-day filters and newest-first / oldest-first sorting as repository activity history. Its history table and CSV export contain the same visible records. Comparison cards always compare the two newest snapshots inside the selected period, independent of the table's sort direction. Both history panels operate client-side over the 12 records requested by the dashboard; they do not fetch older pages from the API.

## Browser session cleanup

The web client stores its access and refresh tokens under the `cp_access` and `cp_refresh` session-storage keys. Sign-out and expired-session handling remove only those CODEPULSE-owned keys; they do not clear unrelated values stored by other features or applications on the same origin. The behavior is covered by `apps/web/lib/session-storage.test.mjs`.

## Contribution analytics refresh behavior

The contribution panel keeps the last successfully loaded result visible while a manual refresh is in progress. If GitHub or the API fails during refresh, the panel reports the refresh error and retains the previous result so a transient failure does not erase useful context. The retry control remains available; the initial-load state is shown only when no successful result exists yet.

## Repository table filtering

Repository search uses a short 180 ms debounce so rapid typing does not recompute the filtered and sorted table on every keystroke. The input remains a native search field, and the live result count reports the rows matching the settled query. Sorting and selection continue to operate on the visible filtered rows.

## API response security headers

The API applies baseline browser security headers to every response: MIME sniffing is disabled, framing is denied, referrer information is restricted to the origin when crossing origins, and camera, microphone and geolocation access are disabled. Existing explicitly set values are preserved. These headers complement—not replace—authentication, authorization, input validation, secret scanning, dependency review, HTTPS, and deployment-specific CORS configuration. A Content Security Policy is not emitted by the API because the web application's asset and script policy must be configured at the frontend deployment boundary.

## Refresh-token rotation safeguards

Refresh tokens are bound to the user ID and unique refresh-session ID stored at issuance. The refresh endpoint rejects a token whose subject does not match its stored session, checks the stored expiry and active-user state, and atomically marks the session revoked with a conditional database update before issuing a replacement pair. This makes a refresh token single-use under concurrent requests: only one request can successfully rotate a given session. Regression tests cover successful rotation, replay rejection, and subject/session mismatch.

## Account-wide session revocation

The authenticated `POST /api/v1/auth/logout-all` endpoint revokes every active refresh session for the current user. It is intended for a future “sign out all devices” control and can also be used after suspected account compromise. The endpoint is idempotent and does not affect other users' sessions. Existing access JWTs remain valid until their short expiry (currently 20 minutes); refresh-token revocation prevents those sessions from obtaining replacement access tokens. The normal single-device `POST /api/v1/auth/logout` flow remains unchanged.

## Production API configuration validation

The API settings model validates deployment-sensitive configuration at startup. In `APP_ENV=production`, application and JWT secrets must each be at least 32 characters, must not use documented development placeholders, and must differ from one another. SQLite and wildcard CORS origins are rejected, and the frontend URL must use HTTPS. Configure explicit trusted frontend origins in `CORS_ORIGINS`.

GitHub OAuth client ID and secret must be supplied together. When OAuth is enabled, `TOKEN_ENCRYPTION_KEY` is required and must be a valid Fernet key because OAuth access tokens are encrypted at rest. A configured GitHub callback URL must use HTTPS in production. OAuth remains optional when the application is not using the personal GitHub OAuth flow.

Development defaults remain available for local setup. They are not suitable for production. Set production environment variables through the deployment provider's secret manager, not source control. Configuration validation does not replace HTTPS termination, database backups, rate limiting, or deployment-level secret rotation.

## Authentication endpoint rate limits

The API applies sliding-window limits: login permits 10 requests per client IP per 15 minutes; registration permits 5 per client IP per hour; refresh-token rotation permits 30 per client IP per minute; GitHub OAuth connect and callback each permit 20 per client IP per minute; repository sync and GitHub App imports each permit 10 per client IP per minute. Expensive repository insights and contribution analytics each permit 10 requests per client IP per 5 minutes; source-quality analysis permits 5 per client IP per 5 minutes; the work queue permits 20 per client IP per minute. Excess requests receive HTTP 429 with a `Retry-After` header. When `REDIS_URL` is configured, a Redis Lua script atomically enforces the sliding window across API workers and replicas, using Redis server time and hashed action/client keys. Redis connection failures fail closed with HTTP 503 rather than silently weakening shared enforcement. Without `REDIS_URL`, the API uses the thread-safe, bounded in-memory fallback, which is process-local.

The limiter uses the socket peer address and does not trust caller-supplied forwarding headers. Behind a reverse proxy, clients may share the proxy's observed source IP unless trusted proxy handling is configured at the server/deployment boundary. Do not blindly trust `X-Forwarded-For` from arbitrary clients. Redis provides shared counters, but it does not by itself solve proxy identity configuration or replace edge-level abuse controls.


## Activity timeline export

The activity workspace can export the currently visible timeline to CSV. Export output follows the selected repository, event type, time window, and sort order; it does not fetch additional GitHub data. The file includes event identity, lifecycle timestamps, commit metadata, and saved analysis metrics where available. CSV fields are quoted as needed and text values that could be interpreted as spreadsheet formulas are neutralized. An empty filtered timeline cannot be exported.
