import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { createCategory } from "../../src/server/catalog/management";
import { createManagedUser, listManagedUsers, updateManagedUser } from "../../src/server/auth/users";
import { getAuthenticatedUser, hashSessionToken, type AuthenticatedUser } from "../../src/server/auth/service";
import { checkout, getInvoice } from "../../src/server/transactions/engine";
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
  it("archives the user, revokes old sessions, preserves sales, and supports restoration", async () => {
    const client = await fixture();
    const token = "x".repeat(43);
    const secret = new Uint8Array(32).fill(7);
    const cashier: AuthenticatedUser = {
      userId: "cajero-a",
      loginIdentifier: "cajero-a@example.test",
      role: "CASHIER",
      sessionId: "archived-cashier-session",
      expiresAt: Math.max(now, Date.now()) + 30_000,
    };
    try {
      await client.execute("UPDATE sessions SET expires_at = ? WHERE id = ?", [cashier.expiresAt, actor.sessionId]);
      await client.execute(
        "INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
        [cashier.sessionId, hashSessionToken(token, secret), cashier.userId, now - 1, cashier.expiresAt],
      );
      const sale = await checkout(client, cashier, {
        items: [{ productId: "P-COPA", quantity: 1, expectedUnitPriceCents: 300 }],
        discountBps: 0,
        customer: { kind: "FINAL" },
        payment: { method: "CASH", cashReceivedCents: 1000 },
      }, "archive-user-sale-001", now);
      const invoiceId = sale.invoice!.invoiceId;
      const originalInvoice = await getInvoice(client, actor, invoiceId);
      expect(await getAuthenticatedUser(client, token, secret, now)).toMatchObject({ userId: cashier.userId });
      await expect(updateManagedUser(client, cashier, actor.userId, { active: false }, now + 1))
        .rejects.toMatchObject({ status: 403 });
      await expect(updateManagedUser(client, actor, actor.userId, { active: false }, now + 1))
        .rejects.toMatchObject({ status: 409, code: "LAST_ADMIN_REQUIRED" });

      expect(await updateManagedUser(client, actor, cashier.userId, { active: false }, now + 2))
        .toMatchObject({ id: cashier.userId, active: false });
      expect((await listManagedUsers(client, actor)).find((user) => user.id === cashier.userId)?.active)
        .toBe(false);
      expect((await client.execute("SELECT revoked_at FROM sessions WHERE id = ?", [cashier.sessionId])).rows[0].revoked_at)
        .not.toBeNull();
      expect(await getAuthenticatedUser(client, token, secret, now + 3)).toBeNull();

      expect(await updateManagedUser(client, actor, cashier.userId, { active: true }, now + 4))
        .toMatchObject({ id: cashier.userId, active: true });
      expect(await getAuthenticatedUser(client, token, secret, now + 5)).toBeNull();
      expect(await getInvoice(client, actor, invoiceId)).toEqual(originalInvoice);
      const audit = await client.execute(
        "SELECT action, detail_json FROM admin_audit WHERE entity_id = ? ORDER BY created_at",
        [cashier.userId],
      );
      expect(audit.rows.map((entry) => [entry.action, JSON.parse(String(entry.detail_json))]))
        .toEqual([["USER_CHANGE", { changed: ["active"] }], ["USER_CHANGE", { changed: ["active"] }]]);
    } finally { client.close(); }
  });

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
