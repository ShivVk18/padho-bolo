// Runs before the app becomes interactive (before Next.js adds its own popstate listener), so the
// reading back-guard can intercept browser / Android back first. See src/lib/navGuard.ts.
import { installPopGuard } from "@/lib/navGuard";

try {
  installPopGuard();
} catch {
  /* never block startup */
}
