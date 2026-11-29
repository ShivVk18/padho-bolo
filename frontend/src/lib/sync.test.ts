import { api, ApiClientError } from "./api";
import { getDb } from "./db";
import { assessLocally, CHILDREN_CACHE_KEY, isServerChild } from "./live/offline";
import { syncedServerId, syncPending } from "./sync";
import { child, fakeResult, passage } from "./live/fakes.test-utils";

const listen = { words: [{ word: "राम", start: 0, end: 1, prob: null }], durationSec: 4, transcript: "राम" };

beforeEach(async () => {
  localStorage.clear();
  await getDb().attempts.clear();
  vi.restoreAllMocks();
});

describe("offline attempts (Dexie) + sync", () => {
  it("stores what the server import needs; pending only for server children", async () => {
    localStorage.setItem(CHILDREN_CACHE_KEY, JSON.stringify([{ id: child.id }]));
    expect(isServerChild(child.id)).toBe(true);
    const r = await assessLocally({ child, passage, listen, clientAttemptId: "cid-1" });
    expect(r.client_attempt_id).toBe("cid-1");
    expect(r.word_results[0]).toMatchObject({ word: "राम", status: "correct" });
    const row = await getDb().attempts.get(r.attempt_id);
    expect(row).toMatchObject({ pending_sync: 1, client_attempt_id: "cid-1", passage_text: passage.text, grade: 2, duration_sec: 4 });
    expect(row?.recognised).toHaveLength(1);

    const local = await assessLocally({ child: { ...child, id: 1_000_001 }, passage, listen });
    expect((await getDb().attempts.get(local.attempt_id))?.pending_sync).toBe(0);
  });

  it("posts each pending attempt once (concurrent calls dedupe) and remembers the server id", async () => {
    localStorage.setItem(CHILDREN_CACHE_KEY, JSON.stringify([{ id: child.id }]));
    const a = await assessLocally({ child, passage, listen, clientAttemptId: "cid-a" });
    await assessLocally({ child, passage, listen, clientAttemptId: "cid-b" });
    const post = vi.spyOn(api, "importAttempt").mockImplementation(async (body) =>
      fakeResult({ attempt_id: body.client_attempt_id === "cid-a" ? 501 : 502, source: "imported" }),
    );
    const [x, y] = await Promise.all([syncPending(), syncPending()]);
    expect(x).toEqual({ synced: 2 });
    expect(y).toEqual({ synced: 2 }); // same in-flight run
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[0][0]).toMatchObject({ client_attempt_id: "cid-a", child_id: child.id, passage_text: passage.text, language: "hi", grade: 2, duration_sec: 4 });
    expect(await syncPending()).toEqual({ synced: 0 });
    expect(post).toHaveBeenCalledTimes(2);
    expect(await syncedServerId(`local-${a.attempt_id}`)).toBe(501);
  });

  it("network failure keeps rows pending; a 4xx stops retrying that row", async () => {
    localStorage.setItem(CHILDREN_CACHE_KEY, JSON.stringify([{ id: child.id }]));
    const a = await assessLocally({ child, passage, listen, clientAttemptId: "cid-n" });
    const post = vi.spyOn(api, "importAttempt").mockRejectedValueOnce(new ApiClientError(0, "network", "", ""));
    expect(await syncPending()).toEqual({ synced: 0 });
    expect((await getDb().attempts.get(a.attempt_id))?.pending_sync).toBe(1);
    post.mockRejectedValueOnce(new ApiClientError(404, "child_not_found", "", ""));
    expect(await syncPending()).toEqual({ synced: 0 });
    const row = await getDb().attempts.get(a.attempt_id);
    expect(row).toMatchObject({ pending_sync: 0, sync_error: "child_not_found" });
  });
});
