// v4 parent accounts: guards, register / login, 401 handling, offline without an account.
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Child } from "@contracts/types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { CHILDREN_CACHE_KEY, DEFAULT_PREFS, savePrefs } from "@/lib/prefs";
import { testHealth } from "./fixtures";
import { fixedPoll, renderApp } from "./renderApp";

const online = { kind: "ok", health: testHealth() } as const;
const parent = { id: 1, name: "सुनीता", login: "9876543210", created_at: "2026-11-28T00:00:00Z" };
const riya: Child = { id: 7, name: "रिया", grade: 2, avatar: "lion", reading_language: "hi", created_at: "2026-11-28T00:00:00Z" };

function mockServer(handler: (path: string, init?: RequestInit) => [number, unknown]) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^\/api/, "").split("?")[0];
    const [status, body] = handler(path, init);
    return new Response(JSON.stringify(body), { status });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});
afterEach(() => vi.unstubAllGlobals());

describe("guards", () => {
  it("online without a login: app routes → /login, /start → /register", async () => {
    savePrefs({ ...DEFAULT_PREFS, consent: true, childId: { server: 7 } });
    mockServer(() => [200, []]);
    const a = renderApp("/home", { poll: fixedPoll(online) });
    await waitFor(() => expect(a.router.state.location.pathname).toBe("/login"));
    expect(await screen.findByTestId("login")).toBeInTheDocument();
    a.unmount();
    const b = renderApp("/start", { poll: fixedPoll(online) });
    await waitFor(() => expect(b.router.state.location.pathname).toBe("/register"));
  });

  it("offline, the app still works on this device without an account", async () => {
    savePrefs({ ...DEFAULT_PREFS, consent: true, childId: { server: 7 } });
    window.localStorage.setItem(CHILDREN_CACHE_KEY, JSON.stringify([riya]));
    const { router } = renderApp("/home", { poll: fixedPoll({ kind: "unreachable" }) });
    await waitFor(() => expect(router.state.location.pathname).toBe("/home"));
  });
});

describe("register / login", () => {
  it("registering stores the session and continues into the app", async () => {
    const fetchMock = mockServer((path) => {
      if (path === "/auth/register") return [201, { token: "tok-1", user: parent, claimed_children: 0 }];
      return [200, []];
    });
    const { router } = renderApp("/register", { poll: fixedPoll(online) });
    await userEvent.type(await screen.findByLabelText("आपका नाम"), "सुनीता");
    await userEvent.type(screen.getByLabelText("फ़ोन नंबर या ईमेल"), "9876543210");
    await userEvent.type(screen.getByLabelText("पासवर्ड"), "secret-pass-9");
    await userEvent.click(screen.getByRole("button", { name: /खाता बनाएँ/ }));
    await waitFor(() => expect(useAuth.getState().token).toBe("tok-1"));
    await waitFor(() => expect(router.state.location.pathname).not.toBe("/register"));
    const call = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/auth/register"))!;
    expect(JSON.parse(String(call[1]!.body))).toEqual({ name: "सुनीता", login: "9876543210", password: "secret-pass-9" });
  });

  it("a wrong password shows (and speaks) the server's message", async () => {
    mockServer((path) =>
      path === "/auth/login"
        ? [401, { error: { code: "login_failed", message_hi: "फ़ोन/ईमेल या पासवर्ड सही नहीं है।", message_en: "Wrong" } }]
        : [200, []],
    );
    renderApp("/login", { poll: fixedPoll(online) });
    await userEvent.type(await screen.findByLabelText("फ़ोन नंबर या ईमेल"), "9876543210");
    await userEvent.type(screen.getByLabelText("पासवर्ड"), "nope");
    await userEvent.click(screen.getByRole("button", { name: /लॉग इन करें/ }));
    expect(await screen.findByTestId("auth-error")).toHaveTextContent("पासवर्ड सही नहीं");
    expect(useAuth.getState().token).toBeNull();
  });
});

describe("api client", () => {
  it("sends the bearer token and logs out on 401 auth_required", async () => {
    useAuth.getState().setAuth("tok-9", parent);
    const fetchMock = mockServer(() => [401, { error: { code: "auth_required", message_hi: "", message_en: "" } }]);
    await expect(api.listChildren()).rejects.toThrow();
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok-9");
    expect(useAuth.getState().token).toBeNull();
  });
});

describe("a page without a session (e.g. cached from before accounts)", () => {
  it("a 401 auth_required sends you to /login even if no token was stored", async () => {
    savePrefs({ ...DEFAULT_PREFS, consent: true, childId: { server: 7 } });
    window.localStorage.setItem(CHILDREN_CACHE_KEY, JSON.stringify([riya]));
    // offline first (so the guard lets the page render), then the server answers 401
    mockServer(() => [401, { error: { code: "auth_required", message_hi: "", message_en: "" } }]);
    const { router } = renderApp("/home", { poll: fixedPoll({ kind: "unreachable" }) });
    await expect(api.getPassage(46)).rejects.toThrow();
    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
  });
});
