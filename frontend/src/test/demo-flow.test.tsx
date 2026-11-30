import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderApp } from "./renderApp";

describe("demo mode", () => {
  beforeEach(() => window.history.replaceState(null, "", "/?demo=1"));
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("runs with no backend: home → read with the bundled passage", async () => {
    const poll = vi.fn(() => () => {});
    const { router } = renderApp("/start", { poll });
    expect(await screen.findByText(/आज रिया की पढ़ाई तैयार है/)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/home");
    expect(poll).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "आज की कहानी पढ़ें" }));
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/read\/\d+$/));
    // the bundled demo passage (A2's reader may split it into one element per word)
    await waitFor(() => expect(document.getElementById("main")?.textContent?.replace(/\s+/g, "")).toContain("सोनूअपनीदादीकेसाथबाज़ारगया"));
    expect(screen.getByTestId("connection-pill")).toHaveAttribute("data-connection", "demo");
    expect(screen.queryByTestId("bottom-nav")).toBeNull();
  });
});

describe("first run (browser fallback)", () => {
  it("asks for consent first when the backend is unreachable", async () => {
    const { router } = renderApp("/start");
    expect(await screen.findByText("नमस्ते! मैं उल्लू दीदी हूँ।")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/welcome");
    expect(screen.getByTestId("connection-pill")).toHaveTextContent("इसी फ़ोन पर");
    await userEvent.click(screen.getByRole("button", { name: /ठीक है, शुरू करें/ }));
    expect(await screen.findByText("बच्चे का नाम क्या है?")).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe("/setup"));
    // first run: no bottom nav and no back button on /setup
    expect(screen.queryByTestId("bottom-nav")).toBeNull();
    expect(screen.queryByTestId("back-button")).toBeNull();
  });
});
