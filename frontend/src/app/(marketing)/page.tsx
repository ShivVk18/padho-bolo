// "/" — the landing page. A Server Component, statically generated at build time.
import Landing from "@/components/marketing/Landing";

export const dynamic = "force-static";

export default function HomePage() {
  return <Landing />;
}
