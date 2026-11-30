// Is server-side AI wording available? (No secrets in the answer.)
import { llmConfig, llmConfigured } from "@/lib/ai/llm.server";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ llm: llmConfigured(), model: llmConfigured() ? llmConfig().model : null });
}
