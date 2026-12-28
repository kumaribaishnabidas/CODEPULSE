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

Implemented foundation: account registration/login, JWT session endpoints, GitHub OAuth connection, encrypted credential storage, and public repository metadata synchronization. Repository commit/PR/issue analytics and code-quality analysis are not yet implemented. Do not display fabricated metrics.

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
- `DELETE /api/v1/integrations/github/disconnect` — removes the connection and imported repository records.

Apply schema changes with `alembic upgrade head` from `services/api`. Never expose the GitHub token to the browser or mobile client.
