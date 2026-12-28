# CODEPULSE

**Developer Intelligence Platform**

**Live Demo:** [https://codepulse-aold.vercel.app](https://codepulse-aold.vercel.app) — evidence-based visibility into repository activity, pull-request flow, issue movement, and engineering delivery.

CODEPULSE connects to GitHub with read-only permissions, imports repository metadata, and provides a foundation for analytics grounded in source-platform data. It does not fabricate developer productivity scores or synthetic activity.

## Current implementation

- FastAPI backend with registration, login, current-user, editable profile, refresh, and logout endpoints.
- Argon2 password hashing and JWT access/refresh tokens.
- SQLAlchemy 2 models and Alembic migrations.
- GitHub OAuth foundation for public repository metadata, with encrypted token storage.
- Live commit, pull-request, and issue activity from GitHub.
- Contributor activity and collaboration metrics, including weekly commit trends and sampled review / merge latency.
- Repository attention queues for stale pull requests, requested reviews, draft pull requests, stale issues, and unassigned issues.
- Bounded static source inspection with Python AST complexity and transparent file-level indicators.
- Next.js web application with landing, authentication, dashboard, integration settings, and editable account profile pages.
- Global keyboard-accessible command palette (Ctrl/Cmd+K) for fast navigation.
- Expo / React Native mobile client with live repository activity, contribution analytics, work-queue summaries, and source-quality indicators.
- PostgreSQL via Docker Compose and API security tests.

## Technology

| Layer | Technology |
|---|---|
| Web | Next.js 15.5.31, React 18, TypeScript |
| Mobile | Expo, React Native, TypeScript |
| API | Python, FastAPI, Pydantic v2 |
| Persistence | PostgreSQL, SQLAlchemy 2, Alembic |
| Authentication | JWT, Argon2 |
| GitHub | OAuth, read-only public repository metadata |
| Quality | pytest, GitHub Actions |

## Quick start

1. Copy `.env.example` to `.env` and replace the secret values.
2. Start PostgreSQL: `docker compose up -d db`.
3. Install API dependencies: `cd services/api && python -m venv .venv`, activate the environment, then run `pip install -r requirements.txt`.
4. From `services/api`, run `alembic upgrade head` and then `uvicorn app.main:app --reload`.
5. In another terminal, run `cd apps/web && npm install && npm run dev`.

API documentation: http://localhost:8000/docs  
Web application: http://localhost:3000

On Windows PowerShell, activate the virtual environment with `.venv\\Scripts\\Activate.ps1`.

## GitHub OAuth setup

Create a GitHub OAuth App and configure `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `GITHUB_CALLBACK_URL` in `.env`. Generate a Fernet key for `TOKEN_ENCRYPTION_KEY`:

```bash
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

The personal OAuth integration requests basic user identity and public repository metadata only. It does not request private repository or write permissions.

A separate GitHub App integration uses Vercel Connect with the `github/killer` connector. The server requests an app-scoped, short-lived installation token and lists public repositories available to that installation (up to 1,000 per request). Users can select up to 100 repositories per import; the API independently verifies the selection against the installation endpoint before associating metadata with the authenticated CODEPULSE workspace. The token never reaches the browser.

## Project structure

```text
apps/
  web/                 Next.js web client
  mobile/              Expo mobile client
services/
  api/                 FastAPI service, migrations, and tests
docs/                  Development notes and UX/security baseline
.github/workflows/     CI workflow
```

## Verification status

The source tree is an active development baseline. Run the checks in CI and the local development guide before treating a deployment as production-ready. GitHub OAuth credentials and production secrets must be configured outside source control.

## Security

- Never commit `.env` or real credentials.
- Use distinct, high-entropy application and JWT secrets.
- Configure HTTPS, secure cookie-based token handling, rate limiting, and production CORS policy before public production deployment.
- Review GitHub OAuth scopes before expanding integration permissions.
- Static code-quality indicators are not a security audit; production posture also depends on deployment configuration and runtime verification.

See [Development Guide](docs/DEVELOPMENT.md) for environment and implementation notes and [UX and Security Baseline](docs/UX_AND_SECURITY_BASELINE.md) for the adopted SaaS UX patterns, deferred features, and release security checklist.
