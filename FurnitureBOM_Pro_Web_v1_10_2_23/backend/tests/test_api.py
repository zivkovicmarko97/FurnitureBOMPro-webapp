import re
from urllib.parse import urlparse, parse_qs

from app import main


def register_and_login(client, monkeypatch, email="owner@example.com", include_initial_database=True):
    sent_emails = []
    monkeypatch.setattr(main, "send_email", lambda recipient, subject, body: sent_emails.append(body))
    registration = {
        "email": email,
        "password": "correct horse battery staple",
        "display_name": "Workspace Owner",
        "workspace_name": "Workshop",
    }
    if include_initial_database:
        registration["initial_database"] = {
            "projects": [],
            "materials": [],
            "elements": [],
            "hardware": [],
        }
    response = client.post("/api/auth/register", json=registration)
    assert response.status_code == 201
    verify_url = re.search(r"https?://\S+", sent_emails[0]).group(0)
    token = parse_qs(urlparse(verify_url).query)["token"][0]
    verified = client.post("/api/auth/verify-email", json={"token": token})
    assert verified.status_code == 200
    assert client.post("/api/auth/verify-email", json={"token": token}).status_code == 400
    login = client.post(
        "/api/auth/login",
        json={"email": email, "password": "correct horse battery staple"},
    )
    assert login.status_code == 200
    return response.json()["workspace_id"]


def test_registration_without_import_starts_with_empty_workspace(client, monkeypatch):
    workspace_id = register_and_login(client, monkeypatch, include_initial_database=False)
    response = client.get(f"/api/workspaces/{workspace_id}/database")

    assert response.status_code == 200
    assert response.json()["data"] == {
        "schemaVersion": 1,
        "projects": [],
        "elements": [],
        "materials": [],
        "hardware": [],
    }


def csrf_headers(client):
    return {"X-CSRF-Token": client.cookies.get("fbp_csrf")}


def test_registration_verification_and_csrf_logout(client, monkeypatch):
    workspace_id = register_and_login(client, monkeypatch)

    assert client.get("/api/auth/me").json()["email_verified"] is True
    assert client.post("/api/auth/logout").status_code == 403
    logout = client.post("/api/auth/logout", headers=csrf_headers(client))
    assert logout.status_code == 200
    assert client.get("/api/auth/me").status_code == 401
    assert client.get(f"/api/workspaces/{workspace_id}/database").status_code == 401


def test_workspace_access_and_revision_conflicts(client, monkeypatch):
    workspace_id = register_and_login(client, monkeypatch)
    headers = csrf_headers(client)
    first_write = client.put(
        f"/api/workspaces/{workspace_id}/database",
        headers=headers,
        json={
            "expected_revision": 0,
            "data": {
                "schemaVersion": 1,
                "projects": [{"id": "p1"}],
                "elements": [],
                "materials": [],
                "hardware": [],
            },
        },
    )
    assert first_write.status_code == 200
    assert first_write.json()["revision"] == 1

    stale_write = client.put(
        f"/api/workspaces/{workspace_id}/database",
        headers=headers,
        json={
            "expected_revision": 0,
            "data": {"schemaVersion": 1, "projects": [], "elements": [], "materials": [], "hardware": []},
        },
    )
    assert stale_write.status_code == 409
    assert stale_write.json()["detail"]["current_revision"] == 1
    assert client.get(f"/api/workspaces/{workspace_id}/database").json()["data"] == {
        "projects": [{"id": "p1"}]
    }

    client.post("/api/auth/logout", headers=headers)
    register_and_login(client, monkeypatch, email="other@example.com")
    assert client.get(f"/api/workspaces/{workspace_id}/database").status_code == 404


def test_workspace_database_rejects_missing_collections(client, monkeypatch):
    workspace_id = register_and_login(client, monkeypatch)
    response = client.put(
        f"/api/workspaces/{workspace_id}/database",
        headers=csrf_headers(client),
        json={"expected_revision": 0, "data": {"projects": [], "elements": [], "materials": []}},
    )
    assert response.status_code == 422


def test_viewer_cannot_write_workspace(client, monkeypatch):
    workspace_id = register_and_login(client, monkeypatch)
    headers = csrf_headers(client)
    invitations = []
    monkeypatch.setattr(main, "send_email", lambda recipient, subject, body: invitations.append(body))
    invitation_response = client.post(
        f"/api/workspaces/{workspace_id}/invitations",
        headers=headers,
        json={"email": "viewer@example.com", "role": "viewer"},
    )
    assert invitation_response.status_code == 201
    invitation_url = re.search(r"https?://\S+", invitations[0]).group(0)
    invitation_token = parse_qs(urlparse(invitation_url).query)["invite"][0]

    client.post("/api/auth/logout", headers=headers)
    register_and_login(client, monkeypatch, email="viewer@example.com")
    accepted = client.post(
        "/api/workspace-invitations/accept",
        headers=csrf_headers(client),
        json={"token": invitation_token},
    )
    assert accepted.status_code == 200
    denied = client.put(
        f"/api/workspaces/{workspace_id}/database",
        headers=csrf_headers(client),
        json={
            "expected_revision": 0,
            "data": {"schemaVersion": 1, "projects": [], "elements": [], "materials": [], "hardware": []},
        },
    )
    assert denied.status_code == 403
