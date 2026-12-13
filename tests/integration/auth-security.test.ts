import { createClient } from "@libsql/client";
import { describe, expect, it, vi } from "vitest";

import { configureAndVerifyPragmas, runMigrations } from "../../scripts/db/migrator.mjs";
import { seedDemoData } from "../../scripts/db/seed.mjs";
import {
  assertRole,
  authenticate,
  getAuthenticatedUser,
  hashSessionToken,
  rateLimitBuckets,
  revokeSession,
  roleHomePath,
  SESSION_DURATION_MS,
  type AuthenticatedUser,
} from "../../src/server/auth/service";
import {
  hashPassword,
  hashPasswordSync,
  verifyPassword,
} from "../../src/server/auth/password-hash.mjs";
import {
  clearSessionCookie,
  csrfCookie,
  hasValidCsrf,
  internalErrorResponse,
  newCsrfToken,
  sessionCookie,
  sourceAddress,
} from "../../src/server/auth/http";
import {
  authCookieOptions,
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "../../src/server/auth/cookies";
import {
  createManagedUser,
  listManagedUsers,
  updateManagedUser,
} from "../../src/server/auth/users";
import { AuthError } from "../../src/server/auth/service";

const demoPassword = "RosineldaDemoOnly-2026!";
const qaTimestamp = Date.UTC(2026, 11, 11, 15, 0, 0);
const sessionSecret = Buffer.from(
  "rosinelda-auth-test-secret-never-for-deployment",
  "utf8",
);

it("uses a validated edge address only in the managed production runtime", () => {
  const req = new Request("http://localhost/auth", {
    headers: { "x-forwarded-for": "192.0.2.10", "x-vercel-forwarded-for": "192.0.2.11" },
  });
  try {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL", "1");
    expect(sourceAddress(req)).toBe("unknown");
    vi.stubEnv("NODE_ENV", "production");
    expect(sourceAddress(req)).toBe("192.0.2.11");
    expect(sourceAddress(new Request("http://localhost/auth", {
      headers: { "x-vercel-forwarded-for": "192.0.2.11, 192.0.2.12" },
    }))).toBe("unknown");
  } finally {
    vi.unstubAllEnvs();
  }
});

it("returns a generic internal error with correlation and no stack", async () => {
  const response = internalErrorResponse();
  expect(response.status).toBe(503);
  expect(response.headers.get("x-request-id")).toMatch(/^[a-f0-9-]{36}$/);
  expect(await response.json()).toEqual({ error: {
    code: "SERVICE_UNAVAILABLE", message: "El servicio no está disponible. Inténtalo nuevamente.",
  } });
});

async function withAuthDatabase(
  test: (client: ReturnType<typeof createClient>) => Promise<void>,
) {
  const client = createClient({ url: "file::memory:", intMode: "number" });
  try {
    await configureAndVerifyPragmas(client);
    await runMigrations(client);
    await seedDemoData(client);
    await test(client);
  } finally {
    client.close();
  }
}

function adminActor(): AuthenticatedUser {
  return {
    userId: "admin-qa",
    loginIdentifier: "admin@example.test",
    role: "ADMIN",
    sessionId: "session-test-admin",
    expiresAt: qaTimestamp + SESSION_DURATION_MS,
  };
}

function asAdmin(user: { id: string; loginIdentifier: string }): AuthenticatedUser {
  return {
    userId: user.id,
    loginIdentifier: user.loginIdentifier,
    role: "ADMIN",
    sessionId: `session-${user.id}`,
    expiresAt: qaTimestamp + SESSION_DURATION_MS,
  };
}

describe("authentication and role security", () => {
  it("uses salted scrypt hashes and compares passwords without exposing stored hashes", async () => {
    const first = hashPasswordSync(demoPassword);
    const second = hashPasswordSync(demoPassword);

    expect(first).not.toBe(demoPassword);
    expect(first).not.toBe(second);
    expect(await verifyPassword(first, demoPassword)).toBe(true);
    expect(await verifyPassword(first, "NotTheDemoPassword-2026!")).toBe(false);
    expect(await verifyPassword("invalid-stored-value", demoPassword)).toBe(false);
    await expect(hashPassword("short")).rejects.toThrow();
  });

  it("creates a persistent opaque session, enforces expiry, and revokes it on logout", async () => {
    await withAuthDatabase(async (client) => {
      const login = await authenticate(
        client,
        { loginIdentifier: "ADMIN@example.test", password: demoPassword },
        { sourceAddress: "192.0.2.10", secret: sessionSecret, now: qaTimestamp },
      );
      expect(login.status).toBe("authenticated");
      if (login.status !== "authenticated") return;
      expect(login.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(login.token).not.toContain("admin@example.test");
      expect(login.user).toMatchObject({
        loginIdentifier: "admin@example.test",
        role: "ADMIN",
      });

      const session = await getAuthenticatedUser(
        client,
        login.token,
        sessionSecret,
        qaTimestamp + 1,
      );
      expect(session).toMatchObject({
        userId: "admin-qa",
        role: "ADMIN",
        expiresAt: qaTimestamp + SESSION_DURATION_MS,
      });
      expect(
        await getAuthenticatedUser(
          client,
          login.token,
          sessionSecret,
          qaTimestamp + SESSION_DURATION_MS,
        ),
      ).toBeNull();

      await revokeSession(
        client,
        login.token,
        sessionSecret,
        qaTimestamp + 2,
      );
      expect(
        await getAuthenticatedUser(
          client,
          login.token,
          sessionSecret,
          qaTimestamp + 3,
        ),
      ).toBeNull();
      const stored = await client.execute(
        "SELECT token_hash FROM sessions WHERE user_id = 'admin-qa'",
      );
      const storedHash = stored.rows[0].token_hash;
      expect(storedHash).toBeInstanceOf(ArrayBuffer);
      if (storedHash instanceof ArrayBuffer) {
        expect(Buffer.from(storedHash)).toEqual(
          hashSessionToken(login.token, sessionSecret),
        );
      }
    });
  });

  it("returns one generic invalid result and persists a bounded login lockout", async () => {
    await withAuthDatabase(async (client) => {
      const firstInvalid = await authenticate(
        client,
        { loginIdentifier: "missing@example.test", password: demoPassword },
        { sourceAddress: "198.51.100.20", secret: sessionSecret, now: qaTimestamp },
      );
      const wrongPassword = await authenticate(
        client,
        { loginIdentifier: "admin@example.test", password: "IncorrectDemoPass-2026!" },
        { sourceAddress: "198.51.100.20", secret: sessionSecret, now: qaTimestamp + 1 },
      );
      expect(firstInvalid).toEqual({ status: "invalid" });
      expect(wrongPassword).toEqual({ status: "invalid" });

      let lastFailure: Awaited<ReturnType<typeof authenticate>> = firstInvalid;
      for (let attempt = 2; attempt <= 5; attempt += 1) {
        lastFailure = await authenticate(
          client,
          { loginIdentifier: "admin@example.test", password: "IncorrectDemoPass-2026!" },
          {
            sourceAddress: "198.51.100.20",
            secret: sessionSecret,
            now: qaTimestamp + attempt,
          },
        );
      }
      expect(lastFailure.status).toBe("rate-limited");

      const correctWhileLocked = await authenticate(
        client,
        { loginIdentifier: "admin@example.test", password: demoPassword },
        { sourceAddress: "198.51.100.20", secret: sessionSecret, now: qaTimestamp + 6 },
      );
      expect(correctWhileLocked.status).toBe("rate-limited");

      const nextWindow = await authenticate(
        client,
        { loginIdentifier: "admin@example.test", password: demoPassword },
        {
          sourceAddress: "198.51.100.20",
          secret: sessionSecret,
          now: qaTimestamp + 15 * 60 * 1000 + 10_000,
        },
      );
      expect(nextWindow.status).toBe("authenticated");

      const keys = rateLimitBuckets(
        "admin@example.test",
        "198.51.100.20",
        sessionSecret,
      );
      expect(keys.login).not.toContain("admin@example.test");
      expect(
        rateLimitBuckets("ADMIN@example.test", "203.0.113.50", sessionSecret).login,
      ).toEqual(keys.login);
      const limitRows = await client.execute(
        "SELECT bucket_hash FROM auth_attempt_limits",
      );
      expect(limitRows.rows.every((row) => row.bucket_hash instanceof ArrayBuffer))
        .toBe(true);
    });
  });

  it("enforces role checks without exposing administrative user data to CASHIER", async () => {
    await withAuthDatabase(async (client) => {
      const login = await authenticate(
        client,
        { loginIdentifier: "cajero-a@example.test", password: demoPassword },
        { sourceAddress: "192.0.2.11", secret: sessionSecret, now: qaTimestamp },
      );
      expect(login.status).toBe("authenticated");
      if (login.status !== "authenticated") return;
      const actor = await getAuthenticatedUser(
        client,
        login.token,
        sessionSecret,
        qaTimestamp + 1,
      );
      expect(actor?.role).toBe("CASHIER");
      expect(() => assertRole(actor!, ["ADMIN"])).toThrow(
        expect.objectContaining({ status: 403, code: "FORBIDDEN" }),
      );
      expect(() => assertRole(actor!, ["CASHIER"])).not.toThrow();
      expect(roleHomePath("ADMIN")).toBe("/admin");
      expect(roleHomePath("CASHIER")).toBe("/pos");

      await expect(listManagedUsers(client, actor!)).rejects.toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });

    });
  });

  it("revokes active sessions when an administrator changes a user's role", async () => {
    await withAuthDatabase(async (client) => {
      const login = await authenticate(
        client,
        { loginIdentifier: "cajero-a@example.test", password: demoPassword },
        { sourceAddress: "192.0.2.15", secret: sessionSecret, now: qaTimestamp },
      );
      expect(login.status).toBe("authenticated");
      if (login.status !== "authenticated") return;

      const root = adminActor();
      await client.execute("INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)", [root.sessionId, new Uint8Array(32).fill(10), root.userId, qaTimestamp - 1, root.expiresAt]);

      await updateManagedUser(
        client,
        root,
        "cajero-a",
        { role: "ADMIN" },
        qaTimestamp + 1,
      );

      expect(
        await getAuthenticatedUser(
          client,
          login.token,
          sessionSecret,
          qaTimestamp + 2,
        ),
      ).toBeNull();
    });
  });

  it("protects the last active administrator and revokes sessions after account changes", async () => {
    await withAuthDatabase(async (client) => {
      const root = adminActor();
      const rootLogin = await authenticate(
        client,
        { loginIdentifier: root.loginIdentifier, password: demoPassword },
        { sourceAddress: "192.0.2.12", secret: sessionSecret, now: qaTimestamp },
      );
      expect(rootLogin.status).toBe("authenticated");
      if (rootLogin.status !== "authenticated") return;
      await client.execute("INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)", [root.sessionId, new Uint8Array(32).fill(12), root.userId, qaTimestamp - 1, root.expiresAt]);

      await expect(
        updateManagedUser(client, root, root.userId, { active: false }, qaTimestamp + 1),
      ).rejects.toMatchObject({
        status: 409,
        code: "LAST_ADMIN_REQUIRED",
      });
      expect(
        Number(
          (
            await client.execute(
              "SELECT active FROM users WHERE id = 'admin-qa'",
            )
          ).rows[0].active,
        ),
      ).toBe(1);

      const secondAdmin = await createManagedUser(
        client,
        root,
        {
          loginIdentifier: "admin-two@example.test",
          role: "ADMIN",
          password: "SecondAdminPassword-2026!",
        },
        qaTimestamp + 2,
      );
      const secondActor = asAdmin(secondAdmin);
      await client.execute("INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)", [secondActor.sessionId, new Uint8Array(32).fill(11), secondActor.userId, qaTimestamp, secondActor.expiresAt]);
      const cashier = await createManagedUser(
        client,
        secondActor,
        {
          loginIdentifier: "new-cashier@example.test",
          role: "CASHIER",
          password: "NewCashierPassword-2026!",
        },
        qaTimestamp + 3,
      );
      const cashierLogin = await authenticate(
        client,
        {
          loginIdentifier: cashier.loginIdentifier,
          password: "NewCashierPassword-2026!",
        },
        { sourceAddress: "192.0.2.13", secret: sessionSecret, now: qaTimestamp + 4 },
      );
      expect(cashierLogin.status).toBe("authenticated");
      if (cashierLogin.status !== "authenticated") return;

      const passwordReset = await updateManagedUser(
        client,
        root,
        cashier.id,
        { password: "ResetCashierPassword-2026!" },
        qaTimestamp + 5,
      );
      expect(passwordReset.loginIdentifier).toBe(cashier.loginIdentifier);
      expect(
        await getAuthenticatedUser(
          client,
          cashierLogin.token,
          sessionSecret,
          qaTimestamp + 6,
        ),
      ).toBeNull();

      await updateManagedUser(
        client,
        root,
        "admin-qa",
        { active: false },
        qaTimestamp + 7,
      );
      expect(
        await getAuthenticatedUser(
          client,
          rootLogin.token,
          sessionSecret,
          qaTimestamp + 8,
        ),
      ).toBeNull();
      await expect(
        updateManagedUser(
          client,
          secondActor,
          secondAdmin.id,
          { role: "CASHIER" },
          qaTimestamp + 9,
        ),
      ).rejects.toMatchObject({
        status: 409,
        code: "LAST_ADMIN_REQUIRED",
      });

      const audit = await client.execute(
        "SELECT action, entity_type, detail_json FROM admin_audit ORDER BY created_at",
      );
      expect(audit.rows.length).toBeGreaterThanOrEqual(3);
      expect(audit.rows.every((row) => row.action === "USER_CHANGE")).toBe(true);
      expect(JSON.stringify(audit.rows)).not.toContain("Password-2026");
    });
  });

  it("requires a same-origin JSON mutation and a matching CSRF cookie/header", async () => {
    const token = newCsrfToken();
    const valid = new Request("https://rosinelda.example/api/v1/admin/users", {
      method: "POST",
      headers: {
        origin: "https://rosinelda.example",
        "content-type": "application/json",
        cookie: `rosinelda_csrf=${token}`,
        "x-csrf-token": token,
      },
      body: "{}",
    });

    const wrongOrigin = new Request("https://rosinelda.example/api/v1/admin/users", {
      method: "POST",
      headers: {
        origin: "https://attacker.example",
        "content-type": "application/json",
        cookie: `rosinelda_csrf=${token}`,
        "x-csrf-token": token,
      },
      body: "{}",
    });
    const missingHeader = new Request("https://rosinelda.example/api/v1/admin/users", {
      method: "POST",
      headers: {
        origin: "https://rosinelda.example",
        "content-type": "application/json",
        cookie: `rosinelda_csrf=${token}`,
      },
      body: "{}",
    });

    expect(hasValidCsrf(valid)).toBe(true);
    expect(hasValidCsrf(wrongOrigin)).toBe(false);
    expect(hasValidCsrf(missingHeader)).toBe(false);
  });

  it("uses the required session and CSRF cookie security attributes", () => {
    const token = newCsrfToken();
    const developmentSession = sessionCookie(token, false);
    const productionSession = sessionCookie(token, true);
    const productionCsrf = csrfCookie(token, true);

    expect(authCookieOptions(false)).toMatchObject({
      httpOnly: true,
      sameSite: "Lax",
      secure: false,
      path: "/",
    });
    expect(developmentSession).toContain(`${SESSION_COOKIE_NAME}=${token}`);
    expect(developmentSession).toContain("HttpOnly");
    expect(developmentSession).toContain("SameSite=Lax");
    expect(developmentSession).not.toContain("Secure");
    expect(productionSession).toContain("HttpOnly");
    expect(productionSession).toContain("Secure");
    expect(productionCsrf).toContain(`${CSRF_COOKIE_NAME}=${token}`);
    expect(productionCsrf).toContain("SameSite=Strict");
    expect(productionCsrf).toContain("Secure");
    expect(clearSessionCookie(true)).toContain("Max-Age=0");
  });

  it("rejects malformed or inactive demo credentials without revealing account state", async () => {
    await withAuthDatabase(async (client) => {
      await client.execute("UPDATE users SET active = 0 WHERE id = 'cajero-b'");
      const result = await authenticate(
        client,
        { loginIdentifier: "cajero-b@example.test", password: demoPassword },
        { sourceAddress: "192.0.2.14", secret: sessionSecret, now: qaTimestamp },
      );
      expect(result).toEqual({ status: "invalid" });
      expect(() => assertRole(adminActor(), ["CASHIER"])).toThrow(AuthError);
    });
  });
});
