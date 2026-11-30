// Marketing pages ("/", "/credits"): server-rendered, no app shell. Each page brings its own nav and footer.
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
