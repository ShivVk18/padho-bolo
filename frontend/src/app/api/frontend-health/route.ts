// Frontend liveness for uptime checks / Docker HEALTHCHECK. Deliberately NOT /api/health: that path
// belongs to the FastAPI backend (and is proxied to it in one-container deploys).
import pkg from "../../../../package.json";

export const dynamic = "force-static";

export function GET() {
  return Response.json({ ok: true, app: "padho-bolo-web", version: pkg.version });
}
