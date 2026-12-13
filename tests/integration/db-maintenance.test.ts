import { createClient } from "@libsql/client";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createFirstAdmin } from "../../scripts/db/first-admin.mjs";
import { openMaintenanceTarget } from "../../scripts/db/maintenance-target.mjs";
import { inspectDatabase, runMigrations } from "../../scripts/db/migrator.mjs";
import { verifyPassword } from "../../src/server/auth/password-hash.mjs";
import { configureAndVerifyPragmas, withTransactionPragmas } from "../../src/server/db/libsql-pragmas.mjs";

const options = { singleStreamForeignKeys: true };
const fixturePassword = "Local-fixture-only-14!";

describe("database maintenance", () => {
  it("keeps local PRAGMAs and checks foreign keys on the actual transaction", async () => {
    const client = createClient({ url: "file::memory:" });
    const configured = withTransactionPragmas(client);
    try {
      await client.execute("PRAGMA recursive_triggers = OFF");
      await configureAndVerifyPragmas(client);
      expect((await client.execute("PRAGMA recursive_triggers")).rows[0]?.recursive_triggers).toBe(1);
      const tx = await configured.transaction("write");
      try {
        expect((await tx.execute("PRAGMA foreign_keys")).rows[0]?.foreign_keys).toBe(1);
        await tx.rollback();
      } finally {
        tx.close();
      }
      await client.execute("PRAGMA foreign_keys = OFF");
      await expect(configured.transaction("write")).rejects.toThrow(/foreign key enforcement/);
    } finally {
      configured.close();
    }
  });
  it("requires confirmation before constructing a remote client", () => {
    const env = { NODE_ENV: "test" as const, TURSO_DATABASE_URL: "libsql://unit.example.test", TURSO_AUTH_TOKEN: "fixture" };
    expect(() => openMaintenanceTarget(["--remote"], env)).toThrow();
    expect(() => openMaintenanceTarget(["--remote", "--confirm-target", "libsql://other.example.test"], env)).toThrow();
  });

  it("applies and repeats the single-stream migration locally and rejects drift", async () => {
    const client = createClient({ url: "file::memory:" });
    try {
      expect(await inspectDatabase(client)).toEqual({ applied: [], pending: [1, 2, 3, 4, 5], foreignKeyViolations: 0 });
      expect(await runMigrations(client, undefined, options)).toEqual([1, 2, 3, 4, 5]);
      expect(await inspectDatabase(client)).toEqual({ applied: [1, 2, 3, 4, 5], pending: [], foreignKeyViolations: 0 });
      await expect(client.execute("INSERT INTO season_configuration VALUES (1, '{}', 0, 'missing-admin')")).rejects.toThrow();
      expect(await runMigrations(client, undefined, options)).toEqual([]);
      expect((await client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
      expect((await client.execute("PRAGMA foreign_keys")).rows[0]?.foreign_keys).toBe(1);
      await client.execute("UPDATE schema_migrations SET checksum = ? WHERE version = 1", ["0".repeat(64)]);
      await expect(inspectDatabase(client)).rejects.toThrow(/history drift/);
      await expect(runMigrations(client, undefined, options)).rejects.toThrow(/history drift/);
    } finally {
      client.close();
    }
  });

  it("rolls back a migration with broken references and keeps its ledger retryable", async () => {
    const directory = await mkdtemp(join(tmpdir(), "rosinelda-rollback-"));
    const migrationFile = join(directory, "0006_orphan_test.sql");
    const client = createClient({ url: "file::memory:" });
    try {
      await cp(fileURLToPath(new URL("../../db/migrations/", import.meta.url)), directory, { recursive: true });
      await runMigrations(client, directory, options);
      await writeFile(migrationFile, `-- migration: foreign_keys_off
        CREATE TABLE rollback_probe (user_id TEXT REFERENCES users(id));
        INSERT INTO rollback_probe VALUES ('missing-user');
      `);
      await expect(runMigrations(client, directory, options)).rejects.toThrow();
      expect((await client.execute("SELECT version FROM schema_migrations ORDER BY version")).rows)
        .toEqual([{ version: 1 }, { version: 2 }, { version: 3 }, { version: 4 }, { version: 5 }]);
      expect((await client.execute("SELECT name FROM sqlite_schema WHERE name='rollback_probe'")).rows).toEqual([]);
      expect((await client.execute("PRAGMA foreign_keys")).rows).toEqual([{ foreign_keys: 1 }]);
      await writeFile(migrationFile, "CREATE TABLE rollback_probe (user_id TEXT REFERENCES users(id));");
      expect(await runMigrations(client, directory, options)).toEqual([6]);
      expect((await client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
    } finally {
      client.close();
      await rm(migrationFile, { force: true });
      for (const filename of ["0001_database_core.sql", "0002_auth_security.sql", "0003_catalog_inventory.sql", "0004_season_configuration.sql", "0005_express.sql"]) {
        await rm(join(directory, filename), { force: true });
      }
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
