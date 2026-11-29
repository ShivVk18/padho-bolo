"""v4: stories written by the in-browser LLM are validated by the server before a child reads them."""
from __future__ import annotations

from tests.helpers import make_child


def test_story_prompt_and_save_generated(client):
    child = make_child(client, grade=1)
    sp = client.get(f"/api/passages/story-prompt?child_id={child['id']}").json()
    assert sp["language"] == "hi" and sp["level"] == 1 and sp["min_words"] < sp["max_words"]
    assert "Hindi" in sp["prompt"] and sp["system"]

    # a valid original Devanagari story of the right length
    words = ("मीना के पास एक लाल गेंद है वह रोज़ आँगन में खेलती है उसका छोटा भाई भी आता है "
             "दोनों हँसते हैं और माँ उन्हें मीठा दूध देती है").split()
    n = max(sp["min_words"], min(len(words), sp["max_words"]))
    text = " ".join((words * 3)[:n]) + "।"
    r = client.post("/api/passages/generated", json={"child_id": child["id"], "text": text, "targets": []})
    assert r.status_code == 201, r.text
    p = r.json()
    assert p["source"] == "generated" and p["level"] == 1 and p["language"] == "hi"
    assert client.get(f"/api/passages/{p['id']}").json()["text"] == p["text"]

    # wrong script, too short, missing practice word, or unsafe words → rejected
    for bad, targets in [("The cat sat on the mat.", []), ("मीना खेलती है।", []), (text, ["रेलगाड़ी"]), (text + " बंदूक", [])]:
        r = client.post("/api/passages/generated", json={"child_id": child["id"], "text": bad, "targets": targets})
        assert r.status_code == 422 and r.json()["error"]["code"] == "story_invalid", bad
