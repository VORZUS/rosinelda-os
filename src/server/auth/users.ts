import "server-only";

import { randomUUID } from "node:crypto";
import type { Client, Transaction } from "@libsql/client";

import { AuthError, assertRole, type AuthenticatedUser, type AuthRole } from "./service";
import { hashPassword } from "./password-hash.mjs";

export interface NewManagedUser {
  loginIdentifier: string;
  role: AuthRole;
  password: string;
}

export interface ManagedUserChanges {
  role?: AuthRole;
  active?: boolean;
  password?: string;
}

export interface ManagedUser {
  id: string;
  loginIdentifier: string;
  role: AuthRole;
  active: boolean;
  createdAt: number;
}

async function assertActiveAdmin(transaction: Transaction, actorId: string) {
  const result = await transaction.execute({
    sql: "SELECT 1 FROM users WHERE id = ? AND role = 'ADMIN' AND active = 1",
    args: [actorId],
  });
  if (result.rows.length === 0) {
    throw new AuthError("Forbidden.", 403, "FORBIDDEN");
  }
}

async function writeAudit(
  transaction: Transaction,
  actorId: string,
  userId: string,
  changeNames: string[],
  now: number,
) {
  await transaction.execute({
    sql: `
      INSERT INTO admin_audit
        (id, actor_user_id, action, entity_type, entity_id, detail_json, created_at)
      VALUES (?, ?, 'USER_CHANGE', 'user', ?, ?, ?)
    `,
    args: [
      randomUUID(),
      actorId,
      userId,
      JSON.stringify({ changed: changeNames }),
      now,
    ],
  });
}

async function rollbackOrAggregate(transaction: Transaction, error: unknown) {
  try {
    await transaction.rollback();
  } catch (rollbackError) {
    throw new AggregateError(
      [error, rollbackError],
      "User administration failed and rollback also failed.",
    );
  }
}

function mapUserRow(row: Record<string, unknown>): ManagedUser {
  return {
    id: String(row.id),
    loginIdentifier: String(row.login_identifier),
    role: String(row.role) as AuthRole,
    active: Number(row.active) === 1,
    createdAt: Number(row.created_at),
  };
}

export async function listManagedUsers(
  client: Client,
  actor: AuthenticatedUser,
): Promise<ManagedUser[]> {
  assertRole(actor, ["ADMIN"]);
  const result = await client.execute(`
    SELECT id, login_identifier, role, active, created_at
    FROM users
    ORDER BY login_identifier COLLATE NOCASE, id
  `);
  return result.rows.map(mapUserRow);
}

export async function createManagedUser(
  client: Client,
  actor: AuthenticatedUser,
  input: NewManagedUser,
  now = Date.now(),
) {
  assertRole(actor, ["ADMIN"]);
  const userId = randomUUID();
  const passwordHash = await hashPassword(input.password);
  const transaction = await client.transaction("write");
  try {
    await assertActiveAdmin(transaction, actor.userId);
    await transaction.execute({
      sql: `
        INSERT INTO users
          (id, login_identifier, password_hash, role, active, created_at)
        VALUES (?, ?, ?, ?, 1, ?)
      `,
      args: [
        userId,
        input.loginIdentifier.trim(),
        passwordHash,
        input.role,
        now,
      ],
    });
    await writeAudit(transaction, actor.userId, userId, ["created", "role"], now);
    await transaction.commit();
    return {
      id: userId,
      loginIdentifier: input.loginIdentifier.trim(),
      role: input.role,
      active: true,
      createdAt: now,
    } satisfies ManagedUser;
  } catch (error) {
    await rollbackOrAggregate(transaction, error);
    throw error;
  }
}

export async function updateManagedUser(
  client: Client,
  actor: AuthenticatedUser,
  userId: string,
  changes: ManagedUserChanges,
  now = Date.now(),
) {
  assertRole(actor, ["ADMIN"]);
  const updatedPasswordHash =
    changes.password === undefined ? undefined : await hashPassword(changes.password);
  const transaction = await client.transaction("write");
  try {
    await assertActiveAdmin(transaction, actor.userId);
    const selected = await transaction.execute({
      sql: `
        SELECT id, login_identifier, password_hash, role, active, created_at
        FROM users
        WHERE id = ?
      `,
      args: [userId],
    });
    const existing = selected.rows[0];
    if (!existing) throw new AuthError("Not found.", 404, "NOT_FOUND");

    const currentRole = String(existing.role) as AuthRole;
    const nextRole = changes.role ?? currentRole;
    const currentActive = Number(existing.active) === 1;
    const nextActive = changes.active ?? currentActive;
    const changeNames = [
      ...(changes.role !== undefined && changes.role !== currentRole ? ["role"] : []),
      ...(changes.active !== undefined && changes.active !== currentActive
        ? ["active"]
        : []),
      ...(changes.password !== undefined ? ["password"] : []),
    ];
    if (changeNames.length === 0) {
      throw new AuthError("No user changes were provided.", 400, "INVALID_REQUEST");
    }

    await writeAudit(transaction, actor.userId, userId, changeNames, now);
    await transaction.execute({
      sql: `
        UPDATE users
        SET role = ?, active = ?, password_hash = ?
        WHERE id = ?
      `,
      args: [
        nextRole,
        nextActive ? 1 : 0,
        updatedPasswordHash ?? existing.password_hash,
        userId,
      ],
    });
    if (updatedPasswordHash !== undefined) {
      await transaction.execute({
        sql: `
          UPDATE sessions
          SET revoked_at = MAX(created_at, ?)
          WHERE user_id = ? AND revoked_at IS NULL
        `,
        args: [now, userId],
      });
    }

    const finalResult = await transaction.execute({
      sql: `
        SELECT id, login_identifier, role, active, created_at
        FROM users
        WHERE id = ?
      `,
      args: [userId],
    });
    await transaction.commit();
    return mapUserRow(finalResult.rows[0]);
  } catch (error) {
    await rollbackOrAggregate(transaction, error);
    if (
      error instanceof Error &&
      error.message.includes("cannot_disable_last_active_admin")
    ) {
      throw new AuthError(
        "No se puede desactivar ni degradar al último administrador activo.",
        409,
        "LAST_ADMIN_REQUIRED",
      );
    }
    throw error;
  }
}
