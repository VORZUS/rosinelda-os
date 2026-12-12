import { randomUUID } from "node:crypto";
import { hashPasswordSync } from "../../src/server/auth/password-hash.mjs";
import { configureAndVerifyPragmas } from "./migrator.mjs";

export async function createFirstAdmin(client, login, password, { remote = false } = {}) {
  const identifier = login.trim().toLocaleLowerCase("en-US");
  if (!identifier || identifier.length > 254 || /[\s\p{C}]/u.test(identifier) ||
      (remote && (identifier.endsWith(".test") || password === "RosineldaDemoOnly-2026!"))) {
    throw new Error("Invalid administrator credentials for this environment.");
  }
  const hash = hashPasswordSync(password);
  const id = randomUUID();
  const now = Date.now();

  await configureAndVerifyPragmas(client);
  const tx = await client.transaction("write");
  try {
    const result = await tx.execute({
      sql: `INSERT INTO users (id, login_identifier, password_hash, role, active, created_at)
            SELECT ?, ?, ?, 'ADMIN', 1, ? WHERE NOT EXISTS (SELECT 1 FROM users)`,
      args: [id, identifier, hash, now],
    });
    if (result.rowsAffected !== 1) throw new Error("Initial setup requires an empty users table.");
    await tx.execute({
      sql: `INSERT INTO admin_audit (id, actor_user_id, action, entity_type, entity_id, detail_json, created_at)
            VALUES (?, ?, 'USER_CHANGE', 'user', ?, '{"operation":"first_admin"}', ?)`,
      args: [randomUUID(), id, id, now],
    });
    await tx.commit();
  } finally {
    tx.close();
  }
}
