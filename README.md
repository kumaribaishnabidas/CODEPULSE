<div align="center">

# CODEPULSE

### Developer Intelligence Platform

**Turn GitHub activity into clear, actionable engineering insight.**

CODEPULSE brings repository activity, collaboration signals, work queues, and lightweight source-health analysis into one web and mobile workspace. It focuses on observable evidence—not fabricated productivity scores.

[Live Demo](https://codepulse-aold.vercel.app) · [Report a Bug](https://github.com/kumaribaishnabidas/CODEPULSE/issues) · [Request a Feature](https://github.com/kumaribaishnabidas/CODEPULSE/issues)

![CI](https://github.com/kumaribaishnabidas/CODEPULSE/actions/workflows/ci.yml/badge.svg)

</div>

---

## What is CODEPULSE?

Software teams generate useful engineering signals across commits, pull requests, reviews, and issues, but those signals are often scattered across repository pages. CODEPULSE consolidates selected GitHub data and presents it as a practical engineering overview.

Connect a GitHub account or import eligible public repositories through the configured GitHub App integration. CODEPULSE then helps you explore recent repository activity, collaboration trends, work that may need attention, and bounded source-code indicators.

> **Measurement philosophy:** CODEPULSE reports observable repository events and transparent analysis heuristics. It does not claim to measure individual productivity, effort, skill, or developer performance.

## Product capabilities

| Area | What it provides |
|---|---|
| Account and sessions | Registration, login, editable display name, JWT access/refresh sessions, single-session logout, and account-wide refresh-session revocation |
| GitHub integration | Personal GitHub OAuth for public repository metadata and a separate server-side GitHub App import flow |
| Repository dashboard | Recent commits, pull requests, issues, headline activity metrics, and repository snapshots |
| Collaboration analytics | Contributor event counts, weekly commit trends, review activity, and sampled review/merge latency |
| Work queue | Triage views for stale pull requests, requested reviews, draft pull requests, stale issues, and unassigned issues |
| Source inspection | Bounded static inspection with Python AST complexity indicators and file-level source metrics |
| Engineering history | Repository and source-quality snapshots, historical comparisons, and CSV exports |
| Web experience | Responsive Next.js dashboard, integration settings, profile page, and keyboard-accessible command palette |
| Mobile experience | Expo / React Native view of repository activity, analytics, queue summaries, and source-quality indicators |

### Screens and workflows

- **Dashboard:** choose an imported repository and review its latest activity and engineering signals.
- **Integrations:** connect GitHub or import repositories through the configured GitHub App flow.
- **Work queue:** search and filter the returned triage sample, then export the visible queue data.
- **Source quality:** inspect the bounded source sample, review heuristic findings, and compare successful historical scans.
- **Profile:** update the account display name and view account details.

No placeholder analytics are substituted when GitHub data is unavailable. API errors and sampling limits should be treated as part of the result.

## Technology stack

| Layer | Stack |
|---|---|
| Web | Next.js 15, React 19, TypeScript |
| Mobile | Expo SDK 51, React Native, TypeScript |
| API | Python 3.12, FastAPI, Pydantic v2 |
| Database | PostgreSQL 16, SQLAlchemy 2, Alembic |
| Authentication | JWT, Argon2 password hashing |
| GitHub | GitHub REST API, personal OAuth, Vercel Connect GitHub App integration |
| Testing | pytest, Node.js built-in test runner, TypeScript checks |
| Automation | GitHub Actions |
| Local infrastructure | Docker Compose |

## Architecture

```text
                         ┌──────────────────────────┐
                         │        GitHub API        │
                         └────────────┬─────────────┘
                                      │
                         OAuth / App installation
                                      │
┌──────────────────┐      ┌───────────▼────────────┐      ┌──────────────────┐
│  Next.js Web App │─────▶│      FastAPI API       │─────▶│   PostgreSQL     │
│                  │      │                        │      │                  │
└──────────────────┘      │ Auth · Insights        │      └──────────────────┘
                          │ Contributions          │
┌──────────────────┐      │ Work queue · Quality   │
│ Expo Mobile App  │─────▶│ Snapshots · Profiles   │
└──────────────────┘      └────────────────────────┘
```

The web and mobile clients communicate with the FastAPI service. The API owns account authorization, repository scoping, persistence, and GitHub data access. The GitHub App installation token is requested server-side through Vercel Connect and is not returned to the browser.

## Repository layout

```text
CODEPULSE/
├── apps/
│   ├── web/                  # Next.js web application
│   └── mobile/               # Expo / React Native application
├── services/
│   └── api/                  # FastAPI service
│       ├── app/              # Routes, models, integrations, analysis
│       ├── migrations/       # Alembic database migrations
│       └── tests/            # API and domain tests
├── docs/
│   ├── DEVELOPMENT.md        # Setup, implementation, API and deployment notes
│   └── UX_AND_SECURITY_BASELINE.md
├── .github/workflows/        # CI and security workflows
├── docker-compose.yml        # Local PostgreSQL service
└── .env.example              # Environment variable template
```

## Getting started

### Prerequisites

- Python **3.12**
- Node.js **22 or newer**
- npm
- Docker Desktop / Docker Engine with Docker Compose
- Git

### 1. Clone the repository

```bash
git clone https://github.com/kumaribaishnabidas/CODEPULSE.git
cd CODEPULSE
```

### 2. Configure environment variables

Create a root-level environment file from the template:

```bash
cp .env.example .env
```

PowerShell equivalent:

```powershell
Copy-Item .env.example .env
```

Review the values before starting the services. The template contains development-oriented values; replace the application and JWT secrets with independent random values. Configure the API, web, and mobile URLs for the environment in which each client runs.

### 3. Start PostgreSQL

```bash
docker compose up -d db
```

The Compose file exposes PostgreSQL on port `5432` and creates a persistent Docker volume. Its sample database credentials are for local development only.

### 4. Install and start the API

```bash
cd services/api
python -m venv .venv
```

Activate the environment:

```bash
# macOS / Linux
source .venv/bin/activate

# Windows PowerShell
.venv\Scripts\Activate.ps1
```

Install dependencies, apply migrations, and start FastAPI:

```bash
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

API base URL: `http://localhost:8000`  
Interactive API documentation: `http://localhost:8000/docs`  
Health endpoint: `http://localhost:8000/health`

### 5. Install and start the web app

In a separate terminal, from the repository root:

```bash
cd apps/web
npm install
npm run dev
```

Web application: `http://localhost:3000`

Set `NEXT_PUBLIC_API_URL` to the API base URL ending in `/api/v1`. For local development this is normally `http://localhost:8000/api/v1`.

### 6. Start the mobile app (optional)

```bash
cd apps/mobile
npm install
npx expo start
```

Set `EXPO_PUBLIC_API_URL` to the API base URL ending in `/api/v1`. When testing on a physical device, use the development computer's LAN IP address instead of `localhost`.

For additional environment, integration, and feature details, see the [Development Guide](docs/DEVELOPMENT.md).

## GitHub integration setup

CODEPULSE supports two distinct GitHub connection paths.

### Personal GitHub OAuth

1. Create a GitHub OAuth App in [GitHub Developer Settings](https://github.com/settings/developers).
2. Set the callback URL to the API callback endpoint for your environment. For local development:

   `http://localhost:8000/api/v1/integrations/github/callback`

3. Configure `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL`, and `FRONTEND_URL` in the API environment.
4. Generate a Fernet key and set `TOKEN_ENCRYPTION_KEY`:

```bash
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

The current personal OAuth flow requests user identity and public repository access. It does not request repository write permissions or private-repository access.

### GitHub App through Vercel Connect

The separate GitHub App import flow uses the Vercel Connect connector UID `github/killer`. The connector must be configured and attached to the Vercel project, and its GitHub App installation must have access to the intended repositories.

The web server requests a short-lived installation token and forwards selected repository IDs to the API for independent verification. The token is not exposed to browser code or persisted as a user credential. This flow currently imports public repositories available to the installation; private repositories require the personal OAuth connection.

See the [Development Guide](docs/DEVELOPMENT.md) for the complete setup procedure and security boundaries.

## Development and verification

Run checks from the relevant workspace.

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

GitHub Actions runs API tests, web unit tests/type checking/production build, and mobile type checking on pushes and pull requests. The workflow badge above reflects the repository's current CI workflow status.

## Legal page status

The `/privacy` and `/terms` routes are product-specific drafts with operator and legal-review placeholders. They are intentionally marked `noindex` and excluded from the sitemap until the responsible operator completes and approves them. Do not treat these draft pages as final legal terms or a substitute for jurisdiction-specific legal review.

## Security and operational notes

- Never commit `.env`, OAuth secrets, JWT secrets, Fernet keys, GitHub installation tokens, or Vercel OIDC tokens.
- Use separate high-entropy `APP_SECRET_KEY` and `JWT_SECRET_KEY` values in production. Production configuration validation rejects weak/default secrets, identical secrets, SQLite, wildcard CORS, and insecure configured origins.
- Use HTTPS and explicitly configured frontend origins in production.
- Refresh tokens are session-bound and single-use; the API supports revoking all refresh sessions for the authenticated account.
- Login and registration have process-local sliding-window rate limits. These are a baseline, **not distributed rate limiting**; multi-worker or multi-replica deployments need a shared limiter at the gateway or in a shared atomic store such as Redis.
- Do not trust arbitrary `X-Forwarded-For` values. Configure trusted proxy handling at the deployment boundary.
- GitHub access is intended to be read-only. Do not expand OAuth or GitHub App permissions without a clear product requirement.
- Static source inspection is bounded and heuristic. It does not execute repository code and is not a full parser, linter, security audit, or definitive maintainability grade.
- Analytics and queue results are subject to GitHub API limits and documented sampling caps. They describe repository activity, not individual productivity.
- Apply database migrations before deploying a new API version. Configure backups, monitoring, secret rotation, and shared rate limiting before broad public production use.

## Project documentation

- [Development Guide](docs/DEVELOPMENT.md) — local setup, endpoints, GitHub integration, data scope, migrations, and implementation details.
- [UX and Security Baseline](docs/UX_AND_SECURITY_BASELINE.md) — product UX patterns and security/release principles.
- [Design and Launch Readiness](docs/LAUNCH_READINESS.md) — 30 visual anti-pattern checks, 20 website launch checks, 20 security checks, and pull-request quality gate.
- [API reference](http://localhost:8000/docs) — available when the API is running locally.
- [GitHub Issues](https://github.com/kumaribaishnabidas/CODEPULSE/issues) — bug reports and feature requests.

## Contributing

Contributions and focused bug reports are welcome.

1. Fork the repository and create a feature branch.
2. Keep changes scoped and include tests for behavior changes.
3. Run the relevant API, web, or mobile checks before opening a pull request.
4. Document configuration changes, new migrations, and security implications.
5. Never include real credentials or private repository data in commits or test fixtures.

## License

No license has been added to this repository yet. Unless and until a license is provided, standard copyright restrictions apply; do not assume the code is available for unrestricted reuse.
