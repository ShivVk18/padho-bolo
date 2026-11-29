import { fireEvent, render, screen } from "@testing-library/react";
import { Blob, Doodle, FloatingBadge, Owl, OwlSvg, WavyUnderline } from "./index";
import type { DoodleType, OwlMood } from "./index";

describe("decor components", () => {
  test("Blob renders an aria-hidden svg for each variant", () => {
    for (const v of [1, 2, 3] as const) {
      const { container, unmount } = render(<Blob variant={v} color="#F4A7C0" className="absolute" />);
      const svg = container.querySelector("svg")!;
      expect(svg).toHaveAttribute("aria-hidden", "true");
      expect(svg.querySelector("path")).toHaveAttribute("fill", "#F4A7C0");
      unmount();
    }
  });

  test.each<DoodleType>(["star", "heart", "squiggle", "arrow", "sparkle"])("Doodle %s", (type) => {
    const { container } = render(<Doodle type={type} size={40} />);
    const svg = container.querySelector(`[data-decor="doodle-${type}"]`)!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("width", "40");
  });

  test("WavyUnderline wraps children and draws a hidden line", () => {
    const { container } = render(
      <h1>
        A coach that <WavyUnderline>talks</WavyUnderline>
      </h1>,
    );
    expect(screen.getByRole("heading")).toHaveTextContent("A coach that talks");
    expect(container.querySelector('[data-decor="wavy-underline"]')).toHaveAttribute("aria-hidden", "true");
  });

  test("FloatingBadge renders its content", () => {
    render(<FloatingBadge delay={0.4} color="#FAD565">+5 शब्द</FloatingBadge>);
    expect(screen.getByText("+5 शब्द")).toBeInTheDocument();
  });

  test.each<OwlMood>(["idle", "listening", "thinking", "happy"])("OwlSvg mood %s is an accessible image", (mood) => {
    const { container } = render(<OwlSvg mood={mood} size={120} />);
    const owl = screen.getByRole("img");
    expect(owl.getAttribute("aria-label")).toContain("उल्लू दीदी");
    expect(owl).toHaveAttribute("data-mood", mood);
    expect(owl).toHaveAttribute("width", "120");
    if (mood === "thinking") expect(container.querySelector('[data-part="magnifier"]')).not.toBeNull();
    if (mood === "listening") expect(container.querySelector('[data-part="sound-rings"]')).not.toBeNull();
    if (mood === "happy") expect(container.querySelector('[data-part="sparkles"]')).not.toBeNull();
  });

  test.each<OwlMood>(["idle", "listening", "thinking", "happy"])("Owl mood %s uses the mascot image with bilingual alt", (mood) => {
    render(<Owl mood={mood} size={120} />);
    const img = screen.getByRole("img") as HTMLImageElement;
    expect(img.tagName).toBe("IMG");
    expect(img.alt).toMatch(/उल्लू दीदी.*Ollie the Owl/);
    expect(img.getAttribute("src")).toMatch(/images\/owl-(wave|listen|think|happy)\.png$/);
    expect(img).toHaveAttribute("data-mood", mood);
    expect(img).toHaveAttribute("width", "120");
  });

  test("Owl falls back to the SVG owl when the image fails to load", () => {
    const { container } = render(<Owl mood="thinking" size={100} />);
    fireEvent.error(screen.getByRole("img"));
    const svg = container.querySelector("svg[data-mood='thinking']");
    expect(svg).not.toBeNull();
    expect(container.querySelector('[data-part="magnifier"]')).not.toBeNull();
  });
});
