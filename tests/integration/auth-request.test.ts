import { afterEach, expect, it, vi } from "vitest";
import { GET as csrfChallenge } from "../../src/app/api/v1/auth/csrf/route";
import { POST as signIn } from "../../src/app/api/v1/auth/session/route";
import { GET as dashboard } from "../../src/app/api/v1/dashboard/route";
import { fetchCsrfToken } from "../../src/lib/auth/csrf";

const adapter = vi.hoisted(() => ({ openDatabase: vi.fn() }));
vi.mock("@/server/db/client", () => ({ createServerDatabaseClient: adapter.openDatabase }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  adapter.openDatabase.mockReset();
});

it("reuses the existing CSRF challenge and combines simultaneous requests in one browser context", async () => {
  const url = "http://127.0.0.1:3140/api/v1/auth/csrf";
  const initial = await csrfChallenge(new Request(url));
  const cookie = initial.headers.get("set-cookie")!.split(";")[0];
  const initialPayload = await initial.json();
  expect(initial.headers.get("set-cookie")).toContain("HttpOnly");
  const second = await csrfChallenge(new Request(url, { headers: { cookie } }));
  expect(await second.json()).toEqual(initialPayload);
  expect(second.headers.has("set-cookie")).toBe(false);

  const getChallenge = vi.fn(async () => Response.json(initialPayload));
  vi.stubGlobal("fetch", getChallenge);
  await expect(Promise.all([fetchCsrfToken(), fetchCsrfToken()]))
    .resolves.toEqual([initialPayload.token, initialPayload.token]);
  expect(getChallenge).toHaveBeenCalledTimes(1);
});

it("rejects wrong origins or mismatched tokens before calling the authentication database", async () => {
  vi.stubEnv("APP_ORIGIN", "http://127.0.0.1:3140");
  const initial = await csrfChallenge(new Request("http://127.0.0.1:3140/api/v1/auth/csrf"));
  const cookie = initial.headers.get("set-cookie")!.split(";")[0];
  const { token } = await initial.json();
  for (const [origin, submittedToken] of [["http://localhost:3140", token], ["http://127.0.0.1:3140", "A".repeat(43)]]) {
    const response = await signIn(new Request("http://127.0.0.1:3140/api/v1/auth/session", {
      method: "POST",
      headers: { origin, cookie, "content-type": "application/json", "x-csrf-token": submittedToken },
      body: JSON.stringify({ loginIdentifier: "qa@example.test", password: "Fixture-only" }),
    }));
    expect(response.status).toBe(403);
  }
  expect(adapter.openDatabase).not.toHaveBeenCalled();
});

it("reports a sanitized correlated failure when the QA database adapter is unavailable", async () => {
  vi.stubEnv("SESSION_SECRET", "test-only-synthetic-session-secret-2026");
  adapter.openDatabase.mockRejectedValue(new Error("QA_SENTINEL_DRIVER_DETAIL"));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const response = await dashboard(new Request("http://localhost/api/v1/dashboard", {
    headers: { cookie: "rosinelda_session=fixture" },
  }));
  const requestId = response.headers.get("x-request-id");
  expect(response.status).toBe(503);
  expect(requestId).toMatch(/^[a-f0-9-]{36}$/);
  expect(await response.json()).toEqual({
    error: { code: "SERVICE_UNAVAILABLE", message: "El servicio no está disponible. Inténtalo nuevamente." },
  });
  expect(log.mock.calls).toEqual([["ROSINELDA_SERVICE_UNAVAILABLE", { requestId }]]);
});
