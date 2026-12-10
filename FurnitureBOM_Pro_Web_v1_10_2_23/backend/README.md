# FurnitureBOM Pro API

This service adds PostgreSQL-backed accounts and shared workspaces while preserving the existing browser application. It serves the current web app from the API origin. The app provides account/workspace controls and explicit, revision-checked transfers; local browser storage is never uploaded automatically.

## Local development

Requires Python 3.12+ and PostgreSQL 16+.

1. Copy `.env.example` to `.env`. Set a unique `SESSION_SECRET` (at least 32 characters) and a long URL-safe `POSTGRES_PASSWORD` for Compose.
2. Create and activate a virtual environment, then install dependencies:

   ```powershell
   py -3.12 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   python -m pip install -r requirements.txt
   ```

3. Ensure PostgreSQL is running and `DATABASE_URL` points to it.
4. Apply migrations and start the app from this directory:

   ```powershell
   alembic upgrade head
   uvicorn app.main:app --reload
   ```

Open `http://localhost:8000`. Health checks are available at `/api/health`.

For a local PostgreSQL container, set `POSTGRES_PASSWORD` in `.env`, then run:

```powershell
docker compose up --build
```

In production, set `APP_ENV=production`, serve only over HTTPS, set the exact public `APP_ORIGIN` and `TRUSTED_HOSTS`, and configure SMTP. Set Microsoft Entra ID client credentials and the callback URL `https://your-domain/api/auth/microsoft/callback` to enable Microsoft sign-in. Secrets belong only in the environment or an untracked `.env`; do not commit them.

## API outline

- `POST /api/auth/register`, `POST /api/auth/verify-email`, `POST /api/auth/login`, `POST /api/auth/logout`
- `POST /api/auth/password-reset`, `POST /api/auth/password-reset/confirm`
- `GET /api/auth/microsoft`, `/api/auth/microsoft/callback`, and authenticated `POST /api/auth/microsoft/link` when configured
- `GET /api/workspaces`, `POST /api/workspaces`
- `GET|PUT /api/workspaces/{id}/database`
- `GET /api/workspaces/{id}/members`, `POST /api/workspaces/{id}/invitations`
- `POST /api/workspace-invitations/accept`

Mutating authenticated requests require the `X-CSRF-Token` header matching the `fbp_csrf` cookie. Session cookies are HTTP-only, hashed before storage, and secure-only in production. Workspace database writes require `expected_revision`; stale writes return `409` rather than silently overwriting another member's changes. Workspace access is checked on every data and membership request.

The existing application stores its database in `localStorage`. Creating an account does not send local data. After signing in, choose a workspace and explicitly upload local data or import its cloud snapshot. Before replacing a non-empty cloud snapshot, the app requires downloading a backup; before replacing non-empty local data, it requires confirmation and saves a local rollback snapshot. Writes include `expected_revision`; a conflict must be refreshed and resolved by the user, never merged or overwritten automatically. This is manual transfer, not continuous synchronization, and the app must be served from the API origin (not opened with `file://`).

## Tests

```powershell
python -m pytest
```

Tests use an isolated in-memory SQLite database. Production and deployment use PostgreSQL.
