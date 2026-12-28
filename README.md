<div align="center">

<img src="apps/web/public/brand/codepulse-mark.svg" alt="CODEPULSE CP logo" width="220" />

# CODEPULSE

### Developer Intelligence Platform

**A clearer view of repository activity, collaboration, and engineering work.**

CODEPULSE brings GitHub repository signals into one web and mobile workspace. Explore recent activity, review collaboration trends, triage open work, and inspect bounded source-quality indicators.

[Open the live prototype](https://codepulse-hazel.vercel.app/) · [Previous demo URL](https://codepulse-aold.vercel.app) · [Report an issue](https://github.com/kumaribaishnabidas/CODEPULSE/issues/new) · [Read the development guide](docs/DEVELOPMENT.md)

[![CI](https://github.com/kumaribaishnabidas/CODEPULSE/actions/workflows/ci.yml/badge.svg)](https://github.com/kumaribaishnabidas/CODEPULSE/actions/workflows/ci.yml)
[![Security](https://github.com/kumaribaishnabidas/CODEPULSE/actions/workflows/security.yml/badge.svg)](https://github.com/kumaribaishnabidas/CODEPULSE/actions/workflows/security.yml)

</div>

---

## Contents

- [Overview](#overview)
- [What you can do](#what-you-can-do)
- [How it works](#how-it-works)
- [Technology](#technology)
- [Repository structure](#repository-structure)
- [Run locally](#run-locally)
- [Connect GitHub](#connect-github)
- [Checks and tests](#checks-and-tests)
- [Data scope and limitations](#data-scope-and-limitations)
- [Security notes](#security-notes)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [License](#license)

## Demo video

**Live prototype:** [https://codepulse-hazel.vercel.app/](https://codepulse-hazel.vercel.app/). A genuine screen-recorded walkthrough of this deployed application is the required demo deliverable. The existing [generated walkthrough artifact](https://github.com/kumaribaishnabidas/CODEPULSE/actions/workflows/demo-video.yml) is only an illustrative animation, not the working-prototype recording. See [the recording guide](docs/DEMO_VIDEO.md).

## Overview

Engineering information is spread across commits, pull requests, reviews, issues, and source files. CODEPULSE collects selected GitHub data and organizes it into a practical workspace for understanding repository activity and deciding what needs attention.

The platform includes a Next.js web application, an Expo mobile application, and a FastAPI service backed by PostgreSQL. Users can connect a personal GitHub account or import eligible public repositories through a GitHub App installation.

> **A note on measurement:** CODEPULSE reports observable repository events and explicitly described analysis heuristics. It does not measure an individual's productivity, effort, skill, or performance.

## What you can do

| Workspace | Capabilities |
|---|---|
| **Dashboard** | Review repository activity, recent commits, pull requests, issues, and saved snapshots. |
| **GitHub integration** | Connect a personal GitHub account or import public repositories available to the configured GitHub App. |
| **Contribution analytics** | Explore contributor event counts, weekly commit trends, review activity, and sampled workflow timings. |
| **Work queue** | Find stale pull requests, review requests, draft pull requests, stale issues, and unassigned issues. |
| **Source quality** | Inspect a bounded source-file sample, including file metrics, Python AST complexity indicators, and heuristic recommendations. |
| **History and exports** | Compare saved activity and source-quality snapshots and export visible results to CSV. |
| **Activity timeline** | Review commit, issue, pull-request, and analysis-snapshot events; filter by event type and date, inspect event metadata, and export the filtered timeline to formula-safe CSV. |
| **Account and sessions** | Register, sign in, update a display name, rotate refresh sessions, and revoke account sessions. |
| **Mobile workspace** | Review repository activity, analytics, queue summaries, and source-quality indicators from an Expo client. |

### Product principles

- Show real API results or an explicit loading, empty, sampling, or error state. Do not replace unavailable GitHub data with fabricated metrics.
- Keep repository access scoped to the authenticated CODEPULSE user.
- Treat source-quality measurements as triage signals, not as a full code audit or definitive quality grade.
- Keep GitHub access read-only. CODEPULSE does not push commits or modify repository content.

## How it works

The clients communicate with the API. The API handles authentication, authorization, GitHub requests, data validation, and persistence.

```text
┌────────────────────┐       ┌─────────────────────────┐
│   Next.js Web App  │──────▶│                         │
└────────────────────┘       │       FastAPI API       │──────▶ PostgreSQL
                             │                         │
┌────────────────────┐       │ Auth · GitHub           │
│ Expo Mobile App    │──────▶│ Insights · Work queue   │
└────────────────────┘       │ Source analysis · History│
                             └────────────┬────────────┘
                                          │
                                          ▼
                                    GitHub REST API
```

The GitHub App installation token is obtained server-side through Vercel Connect. It is not returned to browser code or stored as a user credential. Personal GitHub OAuth is a separate connection path, with its own encrypted token storage.

## Technology

| Layer | Technologies |
|---|---|
| Web | Next.js 15, React 19, TypeScript |
| Mobile | Expo SDK 51, React Native, TypeScript |
| API | Python 3.12, FastAPI, Pydantic v2 |
| Database and migrations | PostgreSQL 16, SQLAlchemy 2, Alembic |
| Authentication | JWT access/refresh sessions, Argon2 password hashing |
| GitHub integration | GitHub REST API, personal OAuth, Vercel Connect GitHub App |
| Rate limiting | Redis-backed shared sliding window, bounded in-memory fallback |
| Testing | pytest, Node.js built-in test runner, TypeScript checks |
| Automation | GitHub Actions |
| Local infrastructure | Docker Compose |

## Repository structure

```text
CODEPULSE/
├── apps/
│   ├── web/                    # Next.js web application
│   └── mobile/                 # Expo / React Native application
├── services/
│   └── api/
│       ├── app/                # FastAPI routes, models and services
│       ├── migrations/         # Alembic migrations
│       └── tests/              # API and domain tests
├── docs/
│   ├── DEVELOPMENT.md          # Setup and implementation guide
│   ├── UX_AND_SECURITY_BASELINE.md
│   └── LAUNCH_READINESS.md
├── .github/workflows/
│   ├── ci.yml                  # API, web and mobile checks
│   └── security.yml            # Secret scan and dependency review
├── docker-compose.yml          # PostgreSQL and Redis
├── .env.example                # Local environment template
└── README.md
```

## Run locally

### Prerequisites

Install the following before starting:

- Git
- Python 3.12
- Node.js 22 or newer and npm
- Docker Engine or Docker Desktop with Docker Compose

### 1. Clone the repository

```bash
git clone https://github.com/kumaribaishnabidas/CODEPULSE.git
cd CODEPULSE
```

### 2. Configure environment variables

Create the root environment file:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

The template is for local development. Before production use, replace the sample application and JWT secrets with separate, randomly generated values. Never commit the populated `.env` file.

The API loads the root environment file when run from `services/api`. Review the API and client URLs in `.env` before starting the applications.

### 3. Start PostgreSQL and Redis

From the repository root:

```bash
docker compose up -d db redis
```

The local services use these default endpoints:

| Service | Local address |
|---|---|
| PostgreSQL | `localhost:5432` |
| Redis | `localhost:6379` |
| API | `localhost:8000` |
| Web | `localhost:3000` |

The Compose database credentials are development-only. Do not reuse them in a deployed environment.

To enable shared rate limiting across API workers, set this in the root `.env` file:

```env
REDIS_URL=redis://localhost:6379/0
```

When `REDIS_URL` is not set, the API uses a bounded, process-local in-memory limiter. If Redis is configured but unavailable, rate-limited requests fail closed rather than silently switching to weaker enforcement.

### 4. Install and start the API

Open a terminal:

```bash
cd services/api
python -m venv .venv
```

Activate the virtual environment.

**macOS / Linux**

```bash
source .venv/bin/activate
```

**Windows PowerShell**

```powershell
.venv\Scripts\Activate.ps1
```

Install dependencies, apply migrations, and start the service:

```bash
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

API endpoints:

- Base URL: [http://localhost:8000](http://localhost:8000)
- Interactive API docs: [http://localhost:8000/docs](http://localhost:8000/docs)
- Health check: [http://localhost:8000/health](http://localhost:8000/health)

### 5. Install and start the web app

In a separate terminal:

```bash
cd apps/web
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Set `NEXT_PUBLIC_API_URL` to the API base URL ending in `/api/v1`. For local development:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
```

### 6. Start the mobile app (optional)

In another terminal:

```bash
cd apps/mobile
npm install
npx expo start
```

Set `EXPO_PUBLIC_API_URL` to the API base URL ending in `/api/v1`. When using a physical device, use your development computer's LAN IP address instead of `localhost`.

For additional setup notes, see the [Development Guide](docs/DEVELOPMENT.md).

## Connect GitHub

CODEPULSE has two distinct GitHub connection options. They are not interchangeable.

### Option A: Personal GitHub OAuth

This flow connects a user's GitHub identity and synchronizes public repository metadata.

1. Create an OAuth App in [GitHub Developer Settings](https://github.com/settings/developers).
2. Set the callback URL to:

   `http://localhost:8000/api/v1/integrations/github/callback`

3. Configure these API environment variables:

   ```env
   GITHUB_CLIENT_ID=
   GITHUB_CLIENT_SECRET=
   GITHUB_CALLBACK_URL=http://localhost:8000/api/v1/integrations/github/callback
   FRONTEND_URL=http://localhost:3000
   TOKEN_ENCRYPTION_KEY=
   ```

4. Generate a Fernet encryption key:

   ```bash
   python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
   ```

The current OAuth flow requests `read:user` and `user:email`. It synchronizes public repositories only and does not request repository write permissions or private-repository access.

### Option B: GitHub App through Vercel Connect

The web application also supports importing public repositories visible to a configured GitHub App installation.

- The Vercel Connect integration UID is `github/killer`.
- The connector must be attached to the relevant Vercel project/environment.
- The installation must have access to the intended repositories.
- The web server requests a short-lived installation token and sends it server-to-server to the API.
- The API independently checks selected repository IDs against the installation's available public repositories.

The installation token is not sent to the browser or persisted as a user credential. This App-import flow does not import private repositories. For setup details, local OIDC configuration, and permission boundaries, read the [Development Guide](docs/DEVELOPMENT.md).

## Checks and tests

Run checks from each workspace.

**API**

```bash
cd services/api
python -m compileall -q app migrations
pytest -q
```

**Web**

```bash
cd apps/web
npm run test
npm run typecheck
npm run build
```

**Mobile**

```bash
cd apps/mobile
npm run typecheck
```

### Continuous integration

GitHub Actions runs the following checks on pushes and pull requests:

| Workflow job | Checks |
|---|---|
| API | Python compilation and pytest suite |
| Web | Node unit tests, TypeScript type checking, Next.js production build |
| Mobile | TypeScript type checking |

The Security workflow runs Gitleaks secret scanning on repository history and dependency review on pull requests. It also has a scheduled weekly scan.

The badges at the top link to the workflow results. A badge reflects workflow status; it should not be interpreted as a claim that every deployment or external integration has been tested.

## Data scope and limitations

CODEPULSE deliberately exposes the limits of the data it analyzes.

- **GitHub API sampling:** contribution analytics, work queues, and source inspection use documented request and file limits. A result may represent a bounded sample rather than a complete repository history.
- **Source analysis:** eligible files are inspected without executing repository code. Python complexity uses AST-based indicators; JavaScript and TypeScript function metrics are heuristic.
- **Maintenance index:** the source-quality index is a deterministic triage heuristic, not an industry-standard score, linter, or security audit.
- **Activity metrics:** commits, reviews, pull requests, and issue counts describe repository events. They are not individual productivity or performance measures.
- **Rate limits:** Redis provides shared atomic rate limiting when configured. Without Redis, the fallback is process-local. GitHub's own API limits also apply.
- **GitHub permissions:** both integration paths are read-only. Personal OAuth currently synchronizes public repositories; the GitHub App flow imports selected public repositories available to its installation.
- **No fabricated fallback data:** failed or unavailable GitHub data should be represented as an error or unavailable state, not as synthetic activity.

See [DEVELOPMENT.md](docs/DEVELOPMENT.md) for endpoint details, sampling methodology, snapshot retention, and implementation notes.

## Security notes

- Keep `.env`, OAuth client secrets, JWT secrets, Fernet keys, GitHub installation tokens, and Vercel OIDC tokens out of source control.
- Use separate, high-entropy `APP_SECRET_KEY` and `JWT_SECRET_KEY` values in production.
- Production API configuration rejects weak/default secrets, identical application/JWT secrets, SQLite, wildcard CORS, and insecure configured origins.
- Use HTTPS and explicitly configured frontend origins in production.
- Refresh tokens are session-bound and single-use. The API supports account-wide refresh-session revocation.
- Configure Redis for shared rate limiting across API workers. Do not trust arbitrary client-supplied `X-Forwarded-For` headers.
- GitHub credentials are encrypted at rest by the API. Do not expose them to browser or mobile code.
- Apply database migrations before deploying a new API version.
- Configure database backups, monitoring, secret rotation, trusted proxy behavior, and deployment access controls before broad production use.

The privacy and terms pages are drafts with operator and legal-review placeholders. They are not final legal documents and should not be treated as publication-ready policies.

## Documentation

| Document | Description |
|---|---|
| [Development Guide](docs/DEVELOPMENT.md) | Local setup, API endpoints, GitHub integration, sampling, migrations, and implementation details. |
| [UX and Security Baseline](docs/UX_AND_SECURITY_BASELINE.md) | Interface behavior, accessibility, security controls, and product principles. |
| [Design and Launch Readiness](docs/LAUNCH_READINESS.md) | Visual review checklist, website launch checks, security checks, and pull-request quality gate. |
| [API reference](http://localhost:8000/docs) | Interactive API documentation when the API is running locally. |
| [GitHub Issues](https://github.com/kumaribaishnabidas/CODEPULSE/issues) | Bug reports and feature requests. |

## Contributing

Contributions and focused bug reports are welcome.

1. Fork the repository and create a feature branch.
2. Keep each change focused on a clear problem or improvement.
3. Add or update tests for behavior changes.
4. Run the relevant API, web, or mobile checks before opening a pull request.
5. Document new environment variables, migrations, and security implications.
6. Never include credentials, private repository data, or real user tokens in commits or test fixtures.

For larger changes, open an issue first to discuss the intended behavior and scope.

## License

No license has been added to this repository. Until a license is published, standard copyright restrictions apply; do not assume the project is available for unrestricted reuse.
