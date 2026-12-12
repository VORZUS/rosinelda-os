import "server-only";

import {
  createHmac,
  randomBytes,
  randomUUID,
} from "node:crypto";
import type { Client, Transaction } from "@libsql/client";

import {
  SESSION_DURATION_MS,
  SESSION_COOKIE_NAME,
} from "./cookies";
import { hashPasswordSync, verifyPassword } from "./password-hash.mjs";

export { SESSION_DURATION_MS, SESSION_COOKIE_NAME };

const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT = 5;
const AUTH_BUCKET_RETENTION_MS = 24 * 60 * 60 * 1000;
const DUMMY_PASSWORD_HASH = hashPasswordSync("RosineldaDummyOnly-2026!");

export type AuthRole = "ADMIN" | "CASHIER";

export interface AuthenticatedUser {
  userId: string;
  loginIdentifier: string;
  role: AuthRole;
  sessionId: string;
  expiresAt: number;
}

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 401 | 403 | 404 | 409 | 429 | 503,
    readonly code: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export function getSessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("Session security configuration is unavailable.");
  }
  return Buffer.from(secret, "utf8");
}

export function hashSessionToken(token: string, secret: Uint8Array) {
  return createHmac("sha256", secret).update(token, "utf8").digest();
}

function hashRateBucket(kind: "login" | "ip", value: string, secret: Uint8Array) {
  return createHmac("sha256", secret)
    .update(`${kind}\0${value}`, "utf8")
    .digest();
}

export function rateLimitBuckets(
  loginIdentifier: string,
  sourceAddress: string,
  secret: Uint8Array,
) {
  const normalizedLogin = loginIdentifier.trim().toLocaleLowerCase("en-US");
  const normalizedAddress = sourceAddress.trim().slice(0, 128) || "unknown";
  return {
    login: hashRateBucket("login", normalizedLogin, secret),
    address: hashRateBucket("ip", normalizedAddress, secret),
  };
}

function rowNumber(value: unknown) {
  return Number(value);
}

async function readRateLimit(
  client: Client | Transaction,
  buckets: Uint8Array[],
  now: number,
) {
  let retryAfterSeconds = 0;
  for (const bucket of buckets) {
    const result = await client.execute({
      sql: `
        SELECT locked_until
        FROM auth_attempt_limits
        WHERE bucket_hash = ?
      `,
      args: [bucket],
    });
    const lockedUntil = result.rows[0]?.locked_until;
    if (lockedUntil !== null && lockedUntil !== undefined && rowNumber(lockedUntil) > now) {
      retryAfterSeconds = Math.max(
        retryAfterSeconds,
        Math.ceil((rowNumber(lockedUntil) - now) / 1000),
      );
    }
  }
  return retryAfterSeconds;
}

async function beginWriteTransaction(client: Client) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await client.transaction("write");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/SQLITE_BUSY|SQLITE_LOCKED/.test(message) || attempt === 2) throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, 20 + Math.floor(Math.random() * 40)),
      );
    }
  }
  throw new Error("Could not acquire an authentication transaction.");
}

async function recordAuthenticationFailure(
  client: Client,
  buckets: Uint8Array[],
  now: number,
) {
  const transaction = await beginWriteTransaction(client);
  try {
    await transaction.execute({
      sql: "DELETE FROM auth_attempt_limits WHERE updated_at < ?",
      args: [now - AUTH_BUCKET_RETENTION_MS],
    });

    for (const bucket of buckets) {
      const result = await transaction.execute({
        sql: `
          SELECT window_started_at, attempt_count
          FROM auth_attempt_limits
          WHERE bucket_hash = ?
        `,
        args: [bucket],
      });
      const row = result.rows[0];
      const windowExpired =
        !row || now - rowNumber(row.window_started_at) >= RATE_WINDOW_MS;
      const windowStartedAt = windowExpired
        ? now
        : rowNumber(row.window_started_at);
      const attemptCount = windowExpired
        ? 1
        : Math.min(rowNumber(row.attempt_count) + 1, 100);
      const lockedUntil =
        attemptCount >= RATE_LIMIT ? now + RATE_WINDOW_MS : null;

      await transaction.execute({
        sql: `
          INSERT INTO auth_attempt_limits
            (bucket_hash, window_started_at, attempt_count, locked_until, updated_at)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(bucket_hash) DO UPDATE SET
            window_started_at = excluded.window_started_at,
            attempt_count = excluded.attempt_count,
            locked_until = excluded.locked_until,
            updated_at = excluded.updated_at
        `,
        args: [bucket, windowStartedAt, attemptCount, lockedUntil, now],
      });
    }

    const retryAfterSeconds = await readRateLimit(transaction, buckets, now);
    await transaction.commit();
    return retryAfterSeconds;
  } catch (error) {
    try {
      await transaction.rollback();
    } catch (rollbackError) {
      throw new AggregateError(
        [error, rollbackError],
        "Recording the authentication failure and rollback both failed.",
      );
    }
    throw error;
  }
}

export type LoginResult =
  | {
      status: "authenticated";
      token: string;
      expiresAt: number;
      user: Pick<AuthenticatedUser, "userId" | "loginIdentifier" | "role">;
    }
  | { status: "invalid" }
  | { status: "rate-limited"; retryAfterSeconds: number };

export async function authenticate(
  client: Client,
  input: { loginIdentifier: string; password: string },
  {
    sourceAddress,
    secret,
    now = Date.now(),
  }: { sourceAddress: string; secret: Uint8Array; now?: number },
): Promise<LoginResult> {
  const loginIdentifier = input.loginIdentifier.trim().toLocaleLowerCase("en-US");
  const buckets = rateLimitBuckets(loginIdentifier, sourceAddress, secret);
  const trustedBuckets = sourceAddress === "unknown" ? [buckets.login] : [buckets.login, buckets.address];
  const retryAfter = await readRateLimit(
    client,
    trustedBuckets,
    now,
  );
  if (retryAfter > 0) {
    return { status: "rate-limited", retryAfterSeconds: retryAfter };
  }

  const found = await client.execute({
    sql: `
      SELECT id, login_identifier, password_hash, role, active
      FROM users
      WHERE login_identifier = ? COLLATE NOCASE
      LIMIT 1
    `,
    args: [loginIdentifier],
  });
  const row = found.rows[0];
  const passwordMatches = await verifyPassword(
    String(row?.password_hash ?? DUMMY_PASSWORD_HASH),
    input.password,
  );
  if (
    !row ||
    row.active !== 1 ||
    !passwordMatches ||
    !["ADMIN", "CASHIER"].includes(String(row.role))
  ) {
    const lockedFor = await recordAuthenticationFailure(
      client,
      trustedBuckets,
      now,
    );
    return lockedFor > 0
      ? { status: "rate-limited", retryAfterSeconds: lockedFor }
      : { status: "invalid" };
  }

  const user = {
    userId: String(row.id),
    loginIdentifier: String(row.login_identifier),
    role: String(row.role) as AuthRole,
  };
  const token = randomBytes(32).toString("base64url");
  const sessionId = randomUUID();
  const expiresAt = now + SESSION_DURATION_MS;
  const tokenHash = hashSessionToken(token, secret);
  const transaction = await beginWriteTransaction(client);
  try {
    const concurrentLock = await readRateLimit(
      transaction,
      trustedBuckets,
      now,
    );
    if (concurrentLock > 0) {
      await transaction.rollback();
      return {
        status: "rate-limited",
        retryAfterSeconds: concurrentLock,
      };
    }

    const currentUser = await transaction.execute({
      sql: `
        SELECT active, password_hash, role
        FROM users
        WHERE id = ?
      `,
      args: [user.userId],
    });
    const current = currentUser.rows[0];
    if (
      !current ||
      current.active !== 1 ||
      current.password_hash !== row.password_hash ||
      current.role !== user.role
    ) {
      await transaction.rollback();
      return { status: "invalid" };
    }

    await transaction.execute({
      sql: `
        INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?)
      `,
      args: [sessionId, tokenHash, user.userId, now, expiresAt],
    });
    await transaction.execute({
      sql: "DELETE FROM auth_attempt_limits WHERE bucket_hash = ?",
      args: [buckets.login],
    });
    await transaction.commit();
    return { status: "authenticated", token, expiresAt, user };
  } catch (error) {
    try {
      await transaction.rollback();
    } catch (rollbackError) {
      throw new AggregateError(
        [error, rollbackError],
        "Authentication failed and rollback also failed.",
      );
    }
    throw error;
  }
}

export async function getAuthenticatedUser(
  client: Client,
  token: string | null | undefined,
  secret: Uint8Array,
  now = Date.now(),
): Promise<AuthenticatedUser | null> {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;

  const result = await client.execute({
    sql: `
      SELECT
        s.id AS session_id,
        s.expires_at,
        u.id AS user_id,
        u.login_identifier,
        u.role
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
        AND s.revoked_at IS NULL
        AND s.expires_at > ?
        AND u.active = 1
    `,
    args: [hashSessionToken(token, secret), now],
  });
  const row = result.rows[0];
  if (!row || !["ADMIN", "CASHIER"].includes(String(row.role))) return null;
  return {
    userId: String(row.user_id),
    loginIdentifier: String(row.login_identifier),
    role: String(row.role) as AuthRole,
    sessionId: String(row.session_id),
    expiresAt: rowNumber(row.expires_at),
  };
}

export async function revokeSession(
  client: Client,
  token: string,
  secret: Uint8Array,
  now = Date.now(),
) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return;
  await client.execute({
    sql: `
      UPDATE sessions
      SET revoked_at = MAX(created_at, ?)
      WHERE token_hash = ? AND revoked_at IS NULL
    `,
    args: [now, hashSessionToken(token, secret)],
  });
}

export function assertRole(
  actor: AuthenticatedUser,
  allowed: readonly AuthRole[],
) {
  if (!allowed.includes(actor.role)) {
    throw new AuthError("Forbidden.", 403, "FORBIDDEN");
  }
}

export function roleHomePath(role: AuthRole) {
  return role === "ADMIN" ? "/admin" : "/pos";
}
