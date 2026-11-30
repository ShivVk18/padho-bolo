"""Single-container demo: the backend serves the built web app with an SPA fallback, API untouched."""
from __future__ import annotations

import importlib

from fastapi.testclient import TestClient


def test_serves_spa_and_keeps_api(tmp_path, monkeypatch, engine):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<html>APP</html>")
    (tmp_path / "assets" / "app.js").write_text("console.log(1)")
    from app.config import settings

    monkeypatch.setattr(settings, "FRONTEND_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "ASR_PRELOAD", False)
    import app.main as main

    m = importlib.reload(main)
    try:
        with TestClient(m.app) as c:
            assert c.get("/").text == "<html>APP</html>"
            assert c.get("/result/42").text == "<html>APP</html>"  # deep link → SPA
            assert c.get("/assets/app.js").text == "console.log(1)"
            assert c.get("/../../etc/passwd").text == "<html>APP</html>"  # no path escape
            assert c.get("/api/health").json()["db"] == "ok"
            assert c.get("/api/nope").status_code == 404
    finally:
        monkeypatch.setattr(settings, "FRONTEND_DIR", None)
        importlib.reload(main)
