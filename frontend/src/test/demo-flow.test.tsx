import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "@/App";
import { AppProvider } from "@/state/AppProvider";

describe("demo mode", () => {
  beforeEach(() => window.history.replaceState(null, "", "/?demo=1"));
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("runs with no backend: home → read with the bundled passage", async () => {
    const poll = vi.fn(() => () => {});
    render(
      <AppProvider pollHealthFn={poll}>
        <MemoryRouter initialEntries={["/"]}>
          <AppRoutes />
        </MemoryRouter>
      </AppProvider>,
    );
    expect(await screen.findByText("रिया")).toBeInTheDocument();
    expect(screen.getByTestId("mode-badge")).toHaveTextContent("🎬 डेमो");
    expect(poll).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "आज की कहानी पढ़ें" }));
    expect(await screen.findByText(/सोनू अपनी दादी के साथ बाज़ार गया/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /शुरू करें/ })).toBeEnabled();
  });
});

describe("first run (browser fallback)", () => {
  it("asks for consent first when the backend is unreachable", async () => {
    const poll = vi.fn((cb: (s: { kind: "unreachable" }) => void) => {
      cb({ kind: "unreachable" });
      return () => {};
    });
    render(
      <AppProvider pollHealthFn={poll as never}>
        <MemoryRouter initialEntries={["/"]}>
          <AppRoutes />
        </MemoryRouter>
      </AppProvider>,
    );
    expect(await screen.findByText("नमस्ते! मैं उल्लू दीदी हूँ।")).toBeInTheDocument();
    expect(screen.getByTestId("mode-badge")).toHaveTextContent("📱 फ़ोन पर");
    await userEvent.click(screen.getByRole("button", { name: /ठीक है, शुरू करें/ }));
    expect(await screen.findByText("बच्चे का नाम क्या है?")).toBeInTheDocument();
  });
});
