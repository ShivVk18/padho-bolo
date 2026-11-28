import { render, screen, within } from "@testing-library/react";
import Landing from "./Landing";

describe("Landing page", () => {
  test("renders semantic structure with one h1 and key sections", () => {
    render(<Landing />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("A reading coach that talks to parents who can't read");
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    for (const name of [/how it works/i, /why reading fluency/i, /private by design/i, /what we hope to hear/i]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeInTheDocument();
    }
  });

  test("demo CTA points at ?demo=1 relative to the Vite base", () => {
    render(<Landing />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    const cta = within(nav).getByRole("link", { name: "Try the demo" });
    expect(cta).toHaveAttribute("href", `${import.meta.env.BASE_URL}?demo=1`);
  });

  test("cites sources and labels quotes as illustrative", () => {
    render(<Landing />);
    expect(screen.getByText(/NIPUN Bharat/)).toBeInTheDocument();
    expect(screen.getByText(/Foundational Learning Study 2022/)).toBeInTheDocument();
    expect(screen.getByText("Illustrative — pilot feedback coming soon")).toBeInTheDocument();
    expect(screen.getAllByText(/illustrative, not a real quote/)).toHaveLength(3);
    expect(screen.getAllByRole("img", { name: /उल्लू दीदी/ }).length).toBeGreaterThan(0);
  });
});
