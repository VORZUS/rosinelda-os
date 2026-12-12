import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { createFirstAdmin } from "../../scripts/db/first-admin.mjs";
import { openMaintenanceTarget } from "../../scripts/db/maintenance-target.mjs";
import { runMigrations } from "../../scripts/db/migrator.mjs";
import { verifyPassword } from "../../src/server/auth/password-hash.mjs";

const options = { singleStreamForeignKeys: true };
const fixturePassword = "Local-fixture-only-14!";

describe("database maintenance", () => {
  it("requires confirmation before constructing a remote client", () => {
    const env = { NODE_ENV: "test" as const, TURSO_DATABASE_URL: "libsql://unit.example.test", TURSO_AUTH_TOKEN: "fixture" };
    expect(() => openMaintenanceTarget(["--remote"], env)).toThrow();
    expect(() => openMaintenanceTarget(["--remote", "--confirm-target", "libsql://other.example.test"], env)).toThrow();
  });

  it("applies and repeats the single-stream migration locally and rejects drift", async () => {
    const client = createClient({ url: "file::memory:" });
    try {
      expect(await runMigrations(client, undefined, options)).toEqual([1, 2, 3]);
      expect(await runMigrations(client, undefined, options)).toEqual([]);
      expect((await client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
      expect((await client.execute("PRAGMA foreign_keys")).rows[0]?.foreign_keys).toBe(1);
      await client.execute("UPDATE schema_migrations SET checksum = ? WHERE version = 1", ["0".repeat(64)]);
      await expect(runMigrations(client, undefined, options)).rejects.toThrow(/history drift/);
    } finally {
      client.close();
    }
  });

  it("creates one hashed ADMIN and audit row, refuses a repeat, and excludes QA identities remotely", async () => {
    const client = createClient({ url: "file::memory:" });
    try {
      await runMigrations(client);
      await expect(createFirstAdmin(client, "admin@example.test", fixturePassword, { remote: true })).rejects.toThrow();
      await createFirstAdmin(client, " Operator@Example.test ", fixturePassword);
      await expect(createFirstAdmin(client, "second@example.test", fixturePassword)).rejects.toThrow(/empty users/);
      const { rows } = await client.execute("SELECT login_identifier, role, password_hash FROM users");
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ login_identifier: "operator@example.test", role: "ADMIN" });
      expect(await verifyPassword(String(rows[0].password_hash), fixturePassword)).toBe(true);
      expect((await client.execute("SELECT action FROM admin_audit")).rows).toEqual([{ action: "USER_CHANGE" }]);
    } finally {
      client.close();
    }
  });
});
