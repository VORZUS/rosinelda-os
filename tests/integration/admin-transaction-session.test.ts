import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { createCategory } from "../../src/server/catalog/management";
import { createManagedUser } from "../../src/server/auth/users";
import type { AuthenticatedUser } from "../../src/server/auth/service";
import { runMigrations } from "../../scripts/db/migrator.mjs";
import { seedDemoData } from "../../scripts/db/seed.mjs";

const now = Date.UTC(2026, 11, 11, 12);
const actor: AuthenticatedUser = { userId: "admin-qa", loginIdentifier: "admin@example.test", role: "ADMIN", sessionId: "admin-session", expiresAt: now + 60_000 };

async function fixture() {
  const client = createClient({ url: "file::memory:", intMode: "number" });
  await runMigrations(client);
  await seedDemoData(client);
  await client.execute("INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)", [actor.sessionId, new Uint8Array(32).fill(3), actor.userId, now - 1, actor.expiresAt]);
  return client;
}

describe("transactional administrative session revalidation", () => {
  it.each(["expired", "revoked", "disabled"] as const)("blocks catalog and user writes when the admin session is %s", async (state) => {
    const client = await fixture();
    try {
      if (state === "expired") await client.execute("UPDATE sessions SET expires_at = ? WHERE id = ?", [now + 1, actor.sessionId]);
      if (state === "revoked") await client.execute("UPDATE sessions SET revoked_at = ? WHERE id = ?", [now, actor.sessionId]);
      if (state === "disabled") {
        const adminRow = await client.execute("SELECT password_hash FROM users WHERE id = ?", [actor.userId]);
        await client.execute("INSERT INTO users (id, login_identifier, password_hash, role, active, created_at) VALUES ('admin-qa-second', 'admin-second@example.test', ?, 'ADMIN', 1, ?)", [adminRow.rows[0].password_hash, now]);
        await client.execute("UPDATE users SET active = 0 WHERE id = ?", [actor.userId]);
      }
      const category = () => createCategory(client, actor, { slug: `guard-${state}`, name: "Guard QA", sortOrder: 9000, status: "PROPOSED" }, now + 2);
      const user = () => createManagedUser(client, actor, { loginIdentifier: `guard-${state}@example.test`, role: "CASHIER", password: "Fictional-only-2026!" }, now + 2);
      await expect(category()).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
      await expect(user()).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
      expect(Number(Object.values((await client.execute("SELECT COUNT(*) FROM categories WHERE slug = ?", [`guard-${state}`])).rows[0])[0])).toBe(0);
    } finally { client.close(); }
  });
});
