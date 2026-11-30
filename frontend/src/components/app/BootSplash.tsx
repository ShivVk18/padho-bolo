// First paint of an app route (server HTML and while the client bundle loads): the owl on cream.
// Static markup only, so it can never differ between server and client.
export function BootSplash() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-cream" role="status" aria-label="लोड हो रहा है" data-testid="boot-splash">
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny static asset, no layout shift */}
      <img src="/images/owl-wave.png" alt="" width={140} height={140} className="animate-pulse" />
    </div>
  );
}
