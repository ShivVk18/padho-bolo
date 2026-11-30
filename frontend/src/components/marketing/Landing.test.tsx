import userEvent from "@testing-library/user-event";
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

  test("'Try the demo' enters the app at /start; 'Watch' opens the scripted demo", () => {
    render(<Landing />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    const cta = within(nav).getByRole("link", { name: "Try the demo" });
    expect(cta).toHaveAttribute("href", "/start");
    for (const a of screen.getAllByRole("link", { name: /try the demo/i })) {
      expect(a).toHaveAttribute("href", "/start");
    }
    expect(screen.getByRole("link", { name: /watch 2-min video/i })).toHaveAttribute("href", "/home?demo=1");
  });

  test("features section and a mobile menu with the section links", async () => {
    render(<Landing />);
    expect(screen.getByRole("heading", { level: 2, name: /said out loud/i })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(
      expect.arrayContaining(["Live word highlighting", "Levels", "Reading health dashboard"]),
    );
    await userEvent.click(screen.getByTestId("landing-menu-button"));
    const menu = document.getElementById("landing-menu")!;
    for (const name of ["How it works", "Impact", "Privacy", "GitHub"]) {
      expect(within(menu).getByRole("link", { name })).toBeInTheDocument();
    }
  });

  test("cites sources and labels quotes as illustrative", () => {
    render(<Landing />);
    expect(screen.getByText(/NIPUN Bharat/)).toBeInTheDocument();
    expect(screen.getByText(/Foundational Learning Study 2022/)).toBeInTheDocument();
    expect(screen.getByText("Illustrative — pilot feedback coming soon")).toBeInTheDocument();
    expect(screen.getAllByText(/illustrative, not a real quote/)).toHaveLength(3);
    expect(screen.getAllByRole("img", { name: /उल्लू दीदी/ }).length).toBeGreaterThan(0);
  });

  test("uses the provided images with bilingual alt text and an AI-image note", () => {
    const { container } = render(<Landing />);
    // next/image serves /_next/image?url=/images/<file>&w=…
    const fileOf = (src: string) => (new URL(src, "http://x").searchParams.get("url") ?? src).split("/").pop();
    const files = [...container.querySelectorAll("img")].map((i) => fileOf(i.getAttribute("src")!));
    for (const f of ["hero.webp", "problem.webp", "step-1.webp", "step-2.webp", "step-3.webp", "step-4.webp", "why-voice.webp", "celebration.webp", "community.webp"]) {
      expect(files).toContain(f);
    }
    for (const img of container.querySelectorAll("img")) {
      const alt = img.getAttribute("alt") ?? "";
      expect(alt).toMatch(/[A-Za-z]/); // English
      expect(alt).toMatch(/[\u0900-\u097F]/); // Hindi
    }
    expect(screen.getByText(/Images are AI-generated and illustrative\./)).toBeInTheDocument();
  });

  test("top marquee ribbon loops seamlessly without duplicating content for screen readers", () => {
    render(<Landing />);
    const ribbon = screen.getByRole("region", { name: "Padho Bolo highlights" });
    const lists = ribbon.querySelectorAll("ul");
    expect(lists).toHaveLength(2);
    expect(lists[0]).not.toHaveAttribute("aria-hidden");
    expect(lists[1]).toHaveAttribute("aria-hidden", "true");
    expect(within(ribbon).getAllByText("Built for parents who can't read")).toHaveLength(2);
    expect(screen.getByRole("region", { name: "Words children practise" })).toBeInTheDocument();
  });
});

