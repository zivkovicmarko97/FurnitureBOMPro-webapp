import html
import json
import logging
import secrets
import smtplib
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated
from urllib.parse import quote

from authlib.integrations.starlette_client import OAuth
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette.middleware.sessions import SessionMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .config import get_settings
from .db import get_db
from .mail import send_email
from .models import (
    AuthSession,
    EmailToken,
    User,
    Workspace,
    WorkspaceInvitation,
    WorkspaceMembership,
    WorkspaceSnapshot,
    now_utc,
)
from .schemas import (
    LoginRequest,
    PasswordResetConfirm,
    PasswordResetRequest,
    RegisterRequest,
    VerifyEmailRequest,
    WorkspaceCreate,
    WorkspaceDatabaseWrite,
    WorkspaceInvitationAccept,
    WorkspaceInvitationCreate,
)
from .security import digest_secret, hash_password, new_secret, verify_password


logger = logging.getLogger("furniturebom")
settings = get_settings()
APP_DIR = Path(__file__).resolve().parents[1]
PROJECT_DIR = APP_DIR.parent
WEB_DIR = PROJECT_DIR if (PROJECT_DIR / "index.html").is_file() else APP_DIR
oauth = OAuth()

if settings.microsoft_client_id and settings.microsoft_client_secret:
    oauth.register(
        name="microsoft",
        client_id=settings.microsoft_client_id,
        client_secret=settings.microsoft_client_secret.get_secret_value(),
        server_metadata_url=(
            "https://login.microsoftonline.com/"
            f"{quote(settings.microsoft_tenant_id, safe='')}/v2.0/.well-known/openid-configuration"
        ),
        client_kwargs={"scope": "openid email profile"},
    )

app = FastAPI(title="FurnitureBOM Pro API", version="0.1.0")
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=settings.allowed_hosts,
)
app.add_middleware(
    SessionMiddleware,
    secret_key=settings.session_secret.get_secret_value(),
    session_cookie="fbp_oauth",
    max_age=600,
    same_site="lax",
    https_only=settings.is_production,
)

# The app is the ASGI entry point; schema creation is handled only by Alembic.


class AuthContext:
    def __init__(self, user: User, session: AuthSession):
        self.user = user
        self.session = session


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def _normalize_email(value: str) -> str:
    return value.strip().casefold()


def _validate_database(data: dict, max_bytes: int | None = None) -> None:
    if not isinstance(data, dict):
        raise HTTPException(status_code=422, detail="Project data must be an object.")
    for key in ("projects", "elements", "materials", "hardware"):
        if not isinstance(data.get(key), list):
            raise HTTPException(status_code=422, detail=f"Project data is missing a valid '{key}' list.")
    limit = max_bytes if max_bytes is not None else settings.max_sync_bytes
    try:
        encoded = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")
    except (TypeError, ValueError) as error:
        raise HTTPException(status_code=422, detail="Project data must be valid JSON.") from error
    if len(encoded) > limit:
        raise HTTPException(status_code=413, detail="Project data exceeds the configured size limit.")


def _create_workspace(
    db: Session,
    name: str,
    owner: User,
    initial_database: dict | None = None,
) -> Workspace:
    clean_name = name.strip()
    if not clean_name:
        raise HTTPException(status_code=422, detail="Workspace name cannot be blank.")
    workspace = Workspace(name=clean_name, created_at=now_utc())
    db.add(workspace)
    db.flush()
    db.add(
        WorkspaceMembership(
            workspace_id=workspace.id,
            user_id=owner.id,
            role="owner",
        )
    )
    db.add(
        WorkspaceSnapshot(
            workspace_id=workspace.id,
            revision=0,
            payload=initial_database
            if initial_database is not None
            else {"schemaVersion": 1, "projects": [], "elements": [], "materials": [], "hardware": []},
        )
    )
    return workspace


def _create_session(db: Session, user: User, response: Response) -> None:
    token = new_secret()
    csrf_token = new_secret()
    expires_at = now_utc() + timedelta(days=settings.session_days)
    auth_session = AuthSession(
        token_hash=digest_secret(token),
        csrf_hash=digest_secret(csrf_token),
        user_id=user.id,
        expires_at=expires_at,
    )
    db.add(auth_session)
    db.commit()
    response.set_cookie(
        settings.session_cookie,
        token,
        max_age=settings.session_days * 86400,
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
        path="/",
    )
    response.set_cookie(
        settings.csrf_cookie,
        csrf_token,
        max_age=settings.session_days * 86400,
        httponly=False,
        secure=settings.is_production,
        samesite="lax",
        path="/",
    )


def _clear_session_cookies(response: Response) -> None:
    response.delete_cookie(settings.session_cookie, path="/", httponly=True, secure=settings.is_production, samesite="lax")
    response.delete_cookie(settings.csrf_cookie, path="/", httponly=False, secure=settings.is_production, samesite="lax")


def _current_auth(db: Session, request: Request) -> AuthContext:
    token = request.cookies.get(settings.session_cookie)
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required.")
    auth_session = db.get(AuthSession, digest_secret(token))
    if auth_session is None or _utc(auth_session.expires_at) <= now_utc():
        if auth_session is not None:
            db.delete(auth_session)
            db.commit()
        raise HTTPException(status_code=401, detail="Session expired. Please sign in again.")
    user = db.get(User, auth_session.user_id)
    if user is None:
        db.delete(auth_session)
        db.commit()
        raise HTTPException(status_code=401, detail="Authentication required.")
    return AuthContext(user, auth_session)


def get_auth_context(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
) -> AuthContext:
    return _current_auth(db, request)


def require_csrf(
    request: Request,
    context: Annotated[AuthContext, Depends(get_auth_context)],
    x_csrf_token: Annotated[str | None, Header()] = None,
) -> AuthContext:
    cookie = request.cookies.get(settings.csrf_cookie)
    if (
        not cookie
        or not x_csrf_token
        or not secrets.compare_digest(cookie, x_csrf_token)
        or not secrets.compare_digest(digest_secret(cookie), context.session.csrf_hash)
    ):
        raise HTTPException(status_code=403, detail="CSRF validation failed.")
    return context


def _workspace_role(db: Session, user_id: str, workspace_id: str) -> str:
    role = db.scalar(
        select(WorkspaceMembership.role).where(
            WorkspaceMembership.user_id == user_id,
            WorkspaceMembership.workspace_id == workspace_id,
        )
    )
    if role is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return role


def _send_email_or_fail(recipient: str, subject: str, body: str) -> None:
    try:
        send_email(recipient, subject, body)
    except (OSError, smtplib.SMTPException, RuntimeError) as error:
        logger.exception("Could not send account email.")
        raise HTTPException(status_code=503, detail="Email delivery failed. Please try again later.") from error


def _issue_email_token(db: Session, user: User, purpose: str) -> str:
    raw_token = new_secret()
    db.add(
        EmailToken(
            token_hash=digest_secret(raw_token),
            user_id=user.id,
            purpose=purpose,
            expires_at=now_utc() + timedelta(hours=1),
        )
    )
    return raw_token


@app.middleware("http")
async def enforce_origin(request: Request, call_next):
    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        origin = request.headers.get("origin")
        if origin and origin.rstrip("/") != settings.app_origin.rstrip("/"):
            return Response(status_code=403, content="Request origin is not allowed.")
    return await call_next(request)


@app.get("/api/health")
def health(db: Annotated[Session, Depends(get_db)]):
    db.execute(text("SELECT 1"))
    return {"status": "ok"}


@app.get("/api/config")
def public_config():
    return {"microsoft_enabled": settings.microsoft_enabled}


@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterRequest, db: Annotated[Session, Depends(get_db)]):
    if payload.initial_database is not None:
        _validate_database(payload.initial_database)
    email = _normalize_email(str(payload.email))
    if not payload.display_name.strip() or not payload.workspace_name.strip():
        raise HTTPException(status_code=422, detail="Name fields cannot be blank.")
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user = User(
        email=email,
        display_name=payload.display_name.strip(),
        password_hash=hash_password(payload.password),
        email_verified=False,
    )
    db.add(user)
    db.flush()
    workspace = _create_workspace(db, payload.workspace_name, user, payload.initial_database)
    token = _issue_email_token(db, user, "verify")
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists.") from error

    verify_url = f"{settings.app_origin}/api/auth/verify-email?token={quote(token)}"
    _send_email_or_fail(
        user.email,
        "Verify your FurnitureBOM Pro account",
        f"Hello {user.display_name},\n\nVerify your email address using this link:\n{verify_url}\n",
    )
    return {"message": "Check your email to verify your account.", "workspace_id": workspace.id}


@app.post("/api/auth/verify-email")
def verify_email(payload: VerifyEmailRequest, db: Annotated[Session, Depends(get_db)]):
    token = db.get(EmailToken, digest_secret(payload.token))
    if token is None or token.purpose != "verify" or token.consumed_at is not None:
        raise HTTPException(status_code=400, detail="Verification link is invalid or expired.")
    if _utc(token.expires_at) <= now_utc():
        raise HTTPException(status_code=400, detail="Verification link is invalid or expired.")
    user = db.get(User, token.user_id)
    if user is None:
        raise HTTPException(status_code=400, detail="Verification link is invalid or expired.")
    user.email_verified = True
    token.consumed_at = now_utc()
    db.commit()
    return {"message": "Email verified. You can now sign in."}


@app.get("/api/auth/verify-email", response_class=HTMLResponse)
def confirm_email_page(token: str):
    escaped_token = html.escape(token, quote=True)
    return f"""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Verify FurnitureBOM Pro account</title>
<body><main><h1>Verify your email</h1>
<form id="verify-form">
<input type="hidden" name="token" value="{escaped_token}">
<button type="submit">Verify email</button></form><p id="result" role="status"></p></main>
<script>
document.getElementById("verify-form").addEventListener("submit", async function (event) {{
  event.preventDefault();
  const token = new FormData(event.currentTarget).get("token");
  const response = await fetch("/api/auth/verify-email", {{
    method: "POST", headers: {{ "Content-Type": "application/json" }},
    body: JSON.stringify({{ token }})
  }});
  const result = await response.json();
  document.getElementById("result").textContent = result.message || result.detail;
}});
</script></body></html>"""


@app.post("/api/auth/verification/resend")
def resend_verification(payload: PasswordResetRequest, db: Annotated[Session, Depends(get_db)]):
    email = _normalize_email(str(payload.email))
    user = db.scalar(select(User).where(User.email == email))
    if user is not None and not user.email_verified:
        token = _issue_email_token(db, user, "verify")
        db.commit()
        verify_url = f"{settings.app_origin}/api/auth/verify-email?token={quote(token)}"
        _send_email_or_fail(
            user.email,
            "Verify your FurnitureBOM Pro account",
            f"Verify your email address using this link:\n{verify_url}\n",
        )
    return {"message": "If the account needs verification, an email has been sent."}


@app.post("/api/auth/login")
def login(payload: LoginRequest, response: Response, db: Annotated[Session, Depends(get_db)]):
    email = _normalize_email(str(payload.email))
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if not user.email_verified:
        raise HTTPException(status_code=403, detail="Verify your email before signing in.")
    _create_session(db, user, response)
    return {"user": {"id": user.id, "email": user.email, "display_name": user.display_name}}


@app.post("/api/auth/logout")
def logout(
    response: Response,
    db: Annotated[Session, Depends(get_db)],
    context: Annotated[AuthContext, Depends(require_csrf)],
):
    db.delete(context.session)
    db.commit()
    _clear_session_cookies(response)
    return {"message": "Signed out."}


@app.get("/api/auth/me")
def current_user(context: Annotated[AuthContext, Depends(get_auth_context)]):
    user = context.user
    return {"id": user.id, "email": user.email, "display_name": user.display_name, "email_verified": user.email_verified}


@app.post("/api/auth/password-reset")
def request_password_reset(payload: PasswordResetRequest, db: Annotated[Session, Depends(get_db)]):
    email = _normalize_email(str(payload.email))
    user = db.scalar(select(User).where(User.email == email))
    if user is not None and user.password_hash is not None:
        token = _issue_email_token(db, user, "reset")
        db.commit()
        reset_url = f"{settings.app_origin.rstrip('/')}/api/auth/password-reset/confirm?token={quote(token)}"
        _send_email_or_fail(
            user.email,
            "Reset your FurnitureBOM Pro password",
            f"Reset your password using this link:\n{reset_url}\n",
        )
    return {"message": "If the account exists, password reset instructions have been sent."}


@app.get("/api/auth/password-reset/confirm", response_class=HTMLResponse)
def password_reset_page(token: str):
    escaped_token = html.escape(token, quote=True)
    return f"""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Reset FurnitureBOM Pro password</title>
<body><main><h1>Choose a new password</h1>
<form id="reset-form">
<input type="hidden" name="token" value="{escaped_token}">
<label>New password <input type="password" name="password" minlength="12" maxlength="256" required></label>
<button type="submit">Change password</button></form><p id="result" role="status"></p></main>
<script>
document.getElementById("reset-form").addEventListener("submit", async function (event) {{
  event.preventDefault();
  const values = new FormData(event.currentTarget);
  const response = await fetch("/api/auth/password-reset/confirm", {{
    method: "POST", headers: {{ "Content-Type": "application/json" }},
    body: JSON.stringify({{ token: values.get("token"), password: values.get("password") }})
  }});
  const result = await response.json();
  document.getElementById("result").textContent = result.message || result.detail;
}});
</script></body></html>"""


@app.post("/api/auth/password-reset/confirm")
def confirm_password_reset(payload: PasswordResetConfirm, db: Annotated[Session, Depends(get_db)]):
    token = db.get(EmailToken, digest_secret(payload.token))
    if token is None or token.purpose != "reset" or token.consumed_at is not None:
        raise HTTPException(status_code=400, detail="Password reset link is invalid or expired.")
    if _utc(token.expires_at) <= now_utc():
        raise HTTPException(status_code=400, detail="Password reset link is invalid or expired.")
    user = db.get(User, token.user_id)
    if user is None:
        raise HTTPException(status_code=400, detail="Password reset link is invalid or expired.")
    user.password_hash = hash_password(payload.password)
    token.consumed_at = now_utc()
    db.query(AuthSession).filter(AuthSession.user_id == user.id).delete(synchronize_session=False)
    db.commit()
    return {"message": "Password changed. Please sign in again."}


@app.get("/api/auth/microsoft")
async def microsoft_login(request: Request):
    if not settings.microsoft_enabled:
        raise HTTPException(status_code=503, detail="Microsoft sign-in is not configured.")
    redirect_uri = f"{settings.app_origin.rstrip('/')}/api/auth/microsoft/callback"
    return await oauth.microsoft.authorize_redirect(request, redirect_uri)


@app.post("/api/auth/microsoft/link")
async def microsoft_link(
    request: Request,
    context: Annotated[AuthContext, Depends(require_csrf)],
):
    if not settings.microsoft_enabled:
        raise HTTPException(status_code=503, detail="Microsoft sign-in is not configured.")
    request.session["microsoft_link_user_id"] = context.user.id
    redirect_uri = f"{settings.app_origin.rstrip('/')}/api/auth/microsoft/callback"
    redirect = await oauth.microsoft.authorize_redirect(request, redirect_uri)
    return {"authorization_url": redirect.headers["location"]}


@app.get("/api/auth/microsoft/callback")
async def microsoft_callback(request: Request, db: Annotated[Session, Depends(get_db)]):
    if not settings.microsoft_enabled:
        raise HTTPException(status_code=503, detail="Microsoft sign-in is not configured.")
    try:
        token = await oauth.microsoft.authorize_access_token(request)
        claims = token.get("userinfo")
        if not claims:
            claims = await oauth.microsoft.parse_id_token(request, token)
    except Exception as error:
        logger.warning("Microsoft sign-in failed.", exc_info=error)
        raise HTTPException(status_code=401, detail="Microsoft sign-in could not be completed.") from error

    subject = claims.get("sub") or claims.get("oid")
    email_claim = claims.get("email") or claims.get("preferred_username")
    if (
        not isinstance(subject, str)
        or not isinstance(email_claim, str)
        or "@" not in email_claim
    ):
        raise HTTPException(status_code=400, detail="Microsoft account did not provide a verified email.")
    email = _normalize_email(email_claim)
    link_user_id = request.session.pop("microsoft_link_user_id", None)
    if link_user_id:
        context = _current_auth(db, request)
        if context.user.id != link_user_id:
            raise HTTPException(status_code=401, detail="Sign in again before linking Microsoft.")
        linked_user = db.scalar(select(User).where(User.microsoft_subject == subject))
        if linked_user is not None and linked_user.id != context.user.id:
            raise HTTPException(status_code=409, detail="This Microsoft account is already linked.")
        context.user.microsoft_subject = subject
        db.commit()
        return RedirectResponse(url="/", status_code=303)

    user = db.scalar(select(User).where(User.microsoft_subject == subject))
    if user is None and db.scalar(select(User.id).where(User.email == email)) is not None:
        raise HTTPException(
            status_code=409,
            detail="This email already has an account. Sign in to it and link Microsoft from account settings.",
        )
    if user is None:
        user = User(
            email=email,
            display_name=claims.get("name") or email,
            microsoft_subject=subject,
            email_verified=claims.get("email_verified") is True,
        )
        db.add(user)
        db.flush()
        workspace_name = (claims.get("name") or email.split("@", 1)[0])[:160]
        _create_workspace(db, workspace_name, user)
        if not user.email_verified:
            verification_token = _issue_email_token(db, user, "verify")
            db.commit()
            verify_url = f"{settings.app_origin.rstrip('/')}/api/auth/verify-email?token={quote(verification_token)}"
            _send_email_or_fail(
                user.email,
                "Verify your FurnitureBOM Pro account",
                f"Verify your email address using this link:\n{verify_url}\n",
            )
            return HTMLResponse(
                "<!doctype html><html lang=\"en\"><meta charset=\"utf-8\">"
                "<title>Verify your email</title><body><h1>Check your email</h1>"
                "<p>Use the verification link we sent before signing in again.</p></body></html>"
            )

    response = RedirectResponse(url="/", status_code=303)
    _create_session(db, user, response)
    return response


@app.get("/api/workspaces")
def list_workspaces(
    db: Annotated[Session, Depends(get_db)],
    context: Annotated[AuthContext, Depends(get_auth_context)],
):
    rows = db.execute(
        select(Workspace, WorkspaceMembership.role, WorkspaceSnapshot.revision)
        .join(WorkspaceMembership, WorkspaceMembership.workspace_id == Workspace.id)
        .join(WorkspaceSnapshot, WorkspaceSnapshot.workspace_id == Workspace.id)
        .where(WorkspaceMembership.user_id == context.user.id)
        .order_by(Workspace.created_at, Workspace.name)
    ).all()
    return [
        {
            "id": workspace.id,
            "name": workspace.name,
            "role": role,
            "revision": revision,
            "created_at": workspace.created_at,
        }
        for workspace, role, revision in rows
    ]


@app.post("/api/workspaces", status_code=201)
def create_workspace(
    payload: WorkspaceCreate,
    db: Annotated[Session, Depends(get_db)],
    context: Annotated[AuthContext, Depends(require_csrf)],
):
    if not payload.name.strip():
        raise HTTPException(status_code=422, detail="Workspace name cannot be blank.")
    workspace = _create_workspace(db, payload.name, context.user)
    db.commit()
    return {"id": workspace.id, "name": workspace.name, "role": "owner", "revision": 0}


@app.get("/api/workspaces/{workspace_id}/database")
def read_workspace_database(
    workspace_id: str,
    db: Annotated[Session, Depends(get_db)],
    context: Annotated[AuthContext, Depends(get_auth_context)],
):
    _workspace_role(db, context.user.id, workspace_id)
    snapshot = db.get(WorkspaceSnapshot, workspace_id)
    if snapshot is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return {"revision": snapshot.revision, "data": snapshot.payload, "updated_at": snapshot.updated_at}


@app.put("/api/workspaces/{workspace_id}/database")
def write_workspace_database(
    workspace_id: str,
    payload: WorkspaceDatabaseWrite,
    db: Annotated[Session, Depends(get_db)],
    context: Annotated[AuthContext, Depends(require_csrf)],
):
    _validate_database(payload.data)
    role = _workspace_role(db, context.user.id, workspace_id)
    if role not in {"owner", "admin", "editor"}:
        raise HTTPException(status_code=403, detail="Your workspace role is read-only.")
    snapshot = db.get(WorkspaceSnapshot, workspace_id)
    if snapshot is None:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    if snapshot.revision != payload.expected_revision:
        raise HTTPException(
            status_code=409,
            detail={"message": "Workspace changed since it was loaded.", "current_revision": snapshot.revision},
        )
    result = db.execute(
        update(WorkspaceSnapshot)
        .where(
            WorkspaceSnapshot.workspace_id == workspace_id,
            WorkspaceSnapshot.revision == payload.expected_revision,
        )
        .values(
            payload=payload.data,
            revision=WorkspaceSnapshot.revision + 1,
            updated_at=now_utc(),
        )
    )
    if result.rowcount != 1:
        db.rollback()
        current_revision = db.scalar(
            select(WorkspaceSnapshot.revision).where(WorkspaceSnapshot.workspace_id == workspace_id)
        )
        raise HTTPException(
            status_code=409,
            detail={"message": "Workspace changed since it was loaded.", "current_revision": current_revision},
        )
    db.commit()
    return {"revision": payload.expected_revision + 1, "updated_at": now_utc()}


@app.get("/api/workspaces/{workspace_id}/members")
def list_workspace_members(
    workspace_id: str,
    db: Annotated[Session, Depends(get_db)],
    context: Annotated[AuthContext, Depends(get_auth_context)],
):
    _workspace_role(db, context.user.id, workspace_id)
    rows = db.execute(
        select(User.id, User.email, User.display_name, WorkspaceMembership.role, WorkspaceMembership.created_at)
        .join(WorkspaceMembership, WorkspaceMembership.user_id == User.id)
        .where(WorkspaceMembership.workspace_id == workspace_id)
        .order_by(WorkspaceMembership.created_at, User.email)
    ).all()
    return [
        {"id": user_id, "email": email, "display_name": name, "role": role, "joined_at": created_at}
        for user_id, email, name, role, created_at in rows
    ]


@app.post("/api/workspaces/{workspace_id}/invitations", status_code=201)
def invite_to_workspace(
    workspace_id: str,
    payload: WorkspaceInvitationCreate,
    db: Annotated[Session, Depends(get_db)],
    context: Annotated[AuthContext, Depends(require_csrf)],
):
    role = _workspace_role(db, context.user.id, workspace_id)
    if role not in {"owner", "admin"}:
        raise HTTPException(status_code=403, detail="Only workspace owners and admins can invite members.")
    email = _normalize_email(str(payload.email))
    token = new_secret()
    invitation = WorkspaceInvitation(
        token_hash=digest_secret(token),
        workspace_id=workspace_id,
        email=email,
        role=payload.role,
        invited_by=context.user.id,
        expires_at=now_utc() + timedelta(days=7),
    )
    db.add(invitation)
    db.flush()
    workspace = db.get(Workspace, workspace_id)
    invitation_url = f"{settings.app_origin.rstrip('/')}/?invite={quote(token)}"
    try:
        send_email(
            email,
            f"Invitation to {workspace.name}",
            f"You have been invited to join {workspace.name} as {payload.role}.\n\n"
            f"Sign in or create an account, then accept the invitation:\n{invitation_url}\n",
        )
    except (OSError, smtplib.SMTPException, RuntimeError) as error:
        db.rollback()
        logger.exception("Could not send workspace invitation.")
        raise HTTPException(status_code=503, detail="Invitation email could not be sent.") from error
    db.commit()
    return {"message": "Invitation sent."}


@app.post("/api/workspace-invitations/accept")
def accept_workspace_invitation(
    payload: WorkspaceInvitationAccept,
    db: Annotated[Session, Depends(get_db)],
    context: Annotated[AuthContext, Depends(require_csrf)],
):
    invitation = db.get(WorkspaceInvitation, digest_secret(payload.token))
    if (
        invitation is None
        or invitation.accepted_at is not None
        or _utc(invitation.expires_at) <= now_utc()
        or invitation.email != _normalize_email(context.user.email)
        or not context.user.email_verified
    ):
        raise HTTPException(status_code=400, detail="Invitation is invalid, expired or addressed to another account.")
    existing = db.get(WorkspaceMembership, (invitation.workspace_id, context.user.id))
    if existing is None:
        db.add(
            WorkspaceMembership(
                workspace_id=invitation.workspace_id,
                user_id=context.user.id,
                role=invitation.role,
            )
        )
    invitation.accepted_at = now_utc()
    db.commit()
    return {"workspace_id": invitation.workspace_id, "role": invitation.role}


@app.get("/")
def frontend():
    return FileResponse(WEB_DIR / "index.html")


if (WEB_DIR / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=WEB_DIR / "assets"), name="assets")
