"""v4 parent accounts: registration, login, sessions, protected routes, per-parent isolation."""
from __future__ import annotations

import shutil

import pytest
from sqlmodel import Session

from app import auth, db
from app.config import settings
from tests.helpers import assess, make_child, words_for

pytestmark = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")

ANON = {"Authorization": ""}


def register(client, login, name="दीपा", password="secret-pass-9"):
    return client.post("/api/auth/register", json={"name": name, "login": login, "password": password}, headers=ANON)


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def test_password_hash_roundtrip():
    h = auth.hash_password("correct horse")
    assert h.startswith("scrypt$") and "correct horse" not in h
    assert auth.verify_password("correct horse", h) and not auth.verify_password("wrong", h)
    assert not auth.verify_password("x", "garbage")


def test_register_login_me_logout(client):
    r = register(client, "Asha@Example.org ")
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["user"]["login"] == "asha@example.org" and body["token"]
    assert set(body["user"]) == {"id", "name", "login", "created_at"}
    assert register(client, "asha@example.org").json()["error"]["code"] == "login_taken"
    assert register(client, "not-an-email").json()["error"]["code"] == "login_invalid"
    short = client.post("/api/auth/register", json={"name": "a", "login": "a@b.co", "password": "short"}, headers=ANON)
    assert short.status_code == 422

    me = client.get("/api/auth/me", headers=bearer(body["token"])).json()
    assert me["name"] == "दीपा"
    bad = client.post("/api/auth/login", json={"login": "asha@example.org", "password": "nope"}, headers=ANON)
    assert bad.status_code == 401 and bad.json()["error"]["code"] == "login_failed"
    ok = client.post("/api/auth/login", json={"login": "ASHA@example.org", "password": "secret-pass-9"}, headers=ANON)
    assert ok.status_code == 200
    token = ok.json()["token"]
    assert client.post("/api/auth/logout", headers=bearer(token)).json() == {"ok": True}
    assert client.get("/api/auth/me", headers=bearer(token)).status_code == 401


def test_phone_login_and_throttle(client):
    assert register(client, "98765 43210").status_code == 201
    for _ in range(10):
        client.post("/api/auth/login", json={"login": "9876543210", "password": "bad"}, headers=ANON)
    r = client.post("/api/auth/login", json={"login": "9876543210", "password": "secret-pass-9"}, headers=ANON)
    assert r.status_code == 429 and r.json()["error"]["code"] == "login_throttled"
    auth.reset_failures()


def test_protected_routes_need_a_login(client):
    child = make_child(client)
    for method, path in [
        ("get", "/api/children"),
        ("post", "/api/children"),
        ("get", f"/api/children/{child['id']}"),
        ("get", f"/api/passages/next?child_id={child['id']}"),
        ("get", f"/api/children/{child['id']}/dashboard"),
        ("get", "/api/dashboard/overview"),
        ("get", f"/api/children/{child['id']}/practice"),
        ("get", f"/api/children/{child['id']}/level"),
        ("get", f"/api/children/{child['id']}/progress"),
        ("get", "/api/attempts/1"),
    ]:
        r = getattr(client, method)(path, headers=ANON)
        assert r.status_code == 401, (path, r.text)
        assert r.json()["error"]["code"] == "auth_required"
    assert client.get("/api/health", headers=ANON).status_code == 200


def test_parents_only_see_their_own_children(client, fake_asr, audio_files):
    mine = make_child(client, name="रिया")
    p = client.get(f"/api/passages/next?child_id={mine['id']}").json()
    fake_asr["words"] = words_for(p["text"])
    attempt = assess(client, mine["id"], p["id"], audio_files["wav"], "audio/wav").json()

    other = register(client, "other@example.org").json()
    h = bearer(other["token"])
    theirs = client.post("/api/children", json={"name": "अमन", "grade": 1, "avatar": "tiger"}, headers=h).json()

    assert [c["id"] for c in client.get("/api/children", headers=h).json()] == [theirs["id"]]
    assert [c["id"] for c in client.get("/api/children").json()] == [mine["id"]]
    for path in (f"/api/children/{mine['id']}", f"/api/children/{mine['id']}/dashboard",
                 f"/api/attempts/{attempt['attempt_id']}", f"/api/passages/next?child_id={mine['id']}"):
        r = client.get(path, headers=h)
        assert r.status_code == 404, (path, r.text)
    assert client.delete(f"/api/children/{mine['id']}", headers=h).status_code == 404
    assert client.patch(f"/api/children/{mine['id']}", json={"name": "x"}, headers=h).status_code == 404
    overview = client.get("/api/dashboard/overview", headers=h).json()
    assert [c["id"] for c in overview["children"]] == [theirs["id"]]


def test_first_parent_claims_children_from_before_accounts(client, engine):
    with Session(engine) as s:  # a v3 child (no owner)
        legacy = db.create_child(s, "पुराना", 2, "lion")
    # the fixture's parent registered before this child existed, so a brand-new database is simulated:
    with Session(engine) as s:
        from app.models import AuthSession, User

        for row in s.exec(__import__("sqlmodel").select(AuthSession)).all():
            s.delete(row)
        for row in s.exec(__import__("sqlmodel").select(User)).all():
            s.delete(row)
        s.commit()
    r = register(client, "first@example.org").json()
    assert r["claimed_children"] == 1
    assert [c["id"] for c in client.get("/api/children", headers=bearer(r["token"])).json()] == [legacy.id]


def test_auth_can_be_turned_off(client, monkeypatch):
    monkeypatch.setattr(settings, "AUTH_REQUIRED", False)
    assert client.get("/api/children", headers=ANON).status_code == 200
