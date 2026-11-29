"""Shared test helpers (LEAD, v3)."""
from __future__ import annotations

import os

from app.scoring import tokenise


def make_child(client, name="रिया", grade=2, avatar="lion") -> dict:
    r = client.post("/api/children", json={"name": name, "grade": grade, "avatar": avatar})
    assert r.status_code == 201, r.text
    return r.json()


def words_for(text: str, drop: set[int] = frozenset(), wrong: dict[int, str] | None = None,
              step: float = 0.5, prob: float = 0.95) -> list[dict]:
    """A scripted Whisper transcript of `text` (one word every `step` seconds)."""
    wrong = wrong or {}
    out, t = [], 0.3
    for i, tok in enumerate(tokenise(text)):
        if i in drop:
            continue
        out.append({"word": wrong.get(i, tok), "start": round(t, 3), "end": round(t + step * 0.8, 3), "prob": prob})
        t += step
    return out


def assess(client, child_id, passage_id, path, mime="audio/webm"):
    with open(path, "rb") as fh:
        return client.post("/api/assess", data={"child_id": str(child_id), "passage_id": str(passage_id)},
                           files={"audio": (os.path.basename(path), fh, mime)})
