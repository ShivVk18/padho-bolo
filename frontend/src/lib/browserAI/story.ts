// A new story written by the open LLM running in this browser, with the child's practice words.
// The server gives the prompt (same rules as its own generator) and validates the result before saving:
// script, length for the child's level, contains the practice words, child-safe words. Up to 3 tries.
import type { Passage } from "@contracts/types";
import { api, ApiClientError } from "@/lib/api";
import { generate } from "./index";

export async function createBrowserStory(childId: number, tries = 3): Promise<Passage> {
  const sp = await api.storyPrompt(childId);
  let last: unknown = null;
  for (let i = 0; i < tries; i++) {
    const text = await generate(sp.system, sp.prompt, Math.min(600, sp.max_words * 6));
    try {
      return await api.saveGenerated({ child_id: childId, text, targets: sp.targets });
    } catch (e) {
      last = e;
      if (!(e instanceof ApiClientError && e.code === "story_invalid")) throw e;
    }
  }
  throw last ?? new Error("story_invalid");
}
