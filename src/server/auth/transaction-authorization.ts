import type { Transaction } from "@libsql/client";
import { AuthError, type AuthenticatedUser, type AuthRole } from "./service";

export async function assertCurrentTransactionRole(
  transaction: Transaction,
  actor: AuthenticatedUser,
  allowed: readonly AuthRole[],
  now = Date.now(),
) {
  const result = await transaction.execute({
    sql: `SELECT u.id, u.login_identifier, u.role
          FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.id = ? AND s.user_id = ? AND s.revoked_at IS NULL
            AND s.expires_at > ? AND u.active = 1`,
    args: [actor.sessionId, actor.userId, now],
  });
  const row = result.rows[0];
  if (!row || !["ADMIN", "CASHIER"].includes(String(row.role))) {
    throw new AuthError("Session expired or revoked.", 401, "UNAUTHENTICATED");
  }
  const role = String(row.role) as AuthRole;
  if (!allowed.includes(role)) throw new AuthError("Forbidden.", 403, "FORBIDDEN");
  return { ...actor, loginIdentifier: String(row.login_identifier), role };
}
