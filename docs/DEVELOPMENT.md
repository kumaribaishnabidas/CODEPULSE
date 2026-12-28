# Development guide

## Backend

Run from `services/api` after installing `requirements.txt`:

```bash
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Configure `DATABASE_URL`, `JWT_SECRET_KEY`, `ACCESS_TOKEN_MINUTES`, `REFRESH_TOKEN_DAYS`, and `CORS_ORIGINS`. The settings loader uses the repository environment; if launching from a different working directory, export variables or copy the environment file into the API working directory.

## Web

Run `npm install && npm run dev` from `apps/web`. Set `NEXT_PUBLIC_API_URL` to the API base URL ending in `/api/v1`.

## Mobile

Run `npm install && npx expo start` from `apps/mobile`. On a physical device, set `EXPO_PUBLIC_API_URL` to your computer's LAN IP, not `localhost`.

## Current scope

Implemented foundation: account registration/login, JWT session endpoints, GitHub OAuth connection, encrypted credential storage, and public repository metadata synchronization. Live repository insights are now available for imported repositories. The dashboard requests commit counts for the previous 30 days, open and recently merged pull-request counts, open issue counts, and the latest five commits, pull requests, and issues directly from GitHub. These are repository activity indicators, not code-quality scores or individual productivity ratings. No sample metrics are displayed.

## GitHub integration

Create a GitHub OAuth App at https://github.com/settings/developers. Set its callback URL to:

`http://localhost:8000/api/v1/integrations/github/callback`

Configure `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL`, `FRONTEND_URL`, and a generated Fernet `TOKEN_ENCRYPTION_KEY` in the backend environment. The initial integration requests only `read:user` and `user:email`; it synchronizes public repositories only and does not request private-repository or write access.

Authenticated endpoints:

- `GET /api/v1/integrations/github/connect` — returns the GitHub authorization URL.
- `GET /api/v1/integrations/github/callback` — validates signed, time-limited state, exchanges the code, and stores the encrypted token.
- `GET /api/v1/integrations/github/status` — reports connection status.
- `POST /api/v1/integrations/github/repositories/sync` — imports the connected account's public repositories.
- `GET /api/v1/integrations/github/repositories` — lists repositories imported for the current CODEPULSE user.
- `GET /api/v1/repositories/{repository_id}/insights` — returns live commit, pull-request, issue counts and recent activity for a repository owned by the authenticated user.
- `GET /api/v1/repositories/{repository_id}/code-quality` — performs bounded static inspection of eligible source files on the repository default branch.
- `DELETE /api/v1/integrations/github/disconnect` — removes the connection and imported repository records.

Apply schema changes with `alembic upgrade head` from `services/api`. Never expose the GitHub token to the browser or mobile client.


## Repository insights

The insights endpoint uses GitHub's commit search, issue search, commits, pulls, and issues APIs. It does not persist activity snapshots; each request fetches current data from GitHub. Counts cover the 30-day period where indicated, while recent activity lists are capped at five items. GitHub API failures and rate limits are surfaced as API errors rather than replaced with sample values.


## Static source inspection

The code-quality endpoint reads GitHub's recursive repository tree and selected Git blobs without executing repository code. It inspects up to 80 source files (Python, JavaScript, JSX, TypeScript, TSX), each no larger than 256 KB, and excludes common dependency/build directories. It reports source lines, long files, TODO/FIXME/XXX markers, approximate long-function indicators, Python syntax parse errors, and AST-based Python decision-point complexity. JavaScript/TypeScript function-length detection is intentionally heuristic. This is not a full linter, security audit, or definitive maintainability score. GitHub API limits and inaccessible files are surfaced as errors; no sample metrics are substituted.


## Mobile dashboard

The Expo dashboard uses the signed-in user's stored access token to retrieve the current user, imported repositories, live repository activity, and bounded source-quality indicators. GitHub OAuth connection and repository synchronization are currently managed through the web integration settings; the mobile app does not request or store GitHub OAuth credentials. Configure `EXPO_PUBLIC_API_URL` to the API base URL ending in `/api/v1` (use the development machine's LAN address on a physical device). Run `npm install && npm run typecheck` from `apps/mobile`.


## Contribution and collaboration analytics

The authenticated endpoint `GET /api/v1/repositories/{repository_id}/contributions` aggregates GitHub REST API events over a 90-day window. It reports contributor commit counts, authored and merged pull requests, review counts, weekly commit totals, average first-review latency, and average merge duration.

The endpoint is deliberately bounded: up to 100 commits, 50 recently updated pull requests, and review details for at most 15 pull requests. The response includes sampling flags and methodology notes. These are observable event counts and workflow timings, not measures of individual productivity, effort, skill, or code quality. GitHub OAuth remains read-only for repository metadata and activity.


## Repository attention queue

The authenticated endpoint `GET /api/v1/repositories/{repository_id}/work-queue` inspects open GitHub pull requests and issues and groups them into triage queues: stale pull requests (7+ days since update), pull requests with requested reviewers, draft pull requests, stale issues (14+ days since update), and unassigned issues.

The endpoint inspects up to 50 open pull requests and 50 open issues, requesting the least recently updated items first so older work is prioritized. A queue can overlap another queue. Staleness uses GitHub's `updated_at` timestamp, not creation time. The response exposes sample limits and methodology notes; this is a maintenance aid, not a contributor performance rating.
