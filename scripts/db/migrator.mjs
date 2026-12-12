import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const defaultMigrationsDirectory = fileURLToPath(
  new URL("../../db/migrations/", import.meta.url),
);

export async function configureAndVerifyPragmas(client) {
  await client.execute("PRAGMA foreign_keys = ON");
  await client.execute("PRAGMA recursive_triggers = ON");

  const foreignKeys = await client.execute("PRAGMA foreign_keys");
  const recursiveTriggers = await client.execute("PRAGMA recursive_triggers");

  if (Number(foreignKeys.rows[0]?.foreign_keys) !== 1) {
    throw new Error("SQLite foreign key enforcement is not enabled.");
  }
  if (Number(recursiveTriggers.rows[0]?.recursive_triggers) !== 1) {
    throw new Error("SQLite recursive triggers are not enabled.");
  }
}

async function loadMigrations(directory) {
  const files = (await readdir(directory))
    .filter((name) => /^\d{4}_[a-z0-9_]+\.sql$/.test(name))
    .sort();

  if (files.length === 0) {
    throw new Error("No versioned SQL migrations were found.");
  }

  const migrations = [];
  for (const [index, filename] of files.entries()) {
    const version = Number(filename.slice(0, 4));
    if (version !== index + 1) {
      throw new Error("Migration versions must be unique and contiguous from 0001.");
    }

    const sql = await readFile(join(directory, filename), "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    const triggers = [
      ...sql.matchAll(/^\s*CREATE\s+TRIGGER\s+([A-Za-z_][A-Za-z0-9_]*)/gim),
    ].map((match) => match[1]);

    migrations.push({
      version,
      filename,
      sql,
      checksum,
      triggers,
      disableForeignKeys: /^\s*-- migration: foreign_keys_off\s*$/m.test(sql),
    });
  }
  return migrations;
}

async function verifyAppliedMigrations(client, migrations) {
  const result = await client.execute(
    "SELECT version, filename, checksum FROM schema_migrations ORDER BY version",
  );
  const byVersion = new Map(migrations.map((migration) => [migration.version, migration]));

  for (const [index, row] of result.rows.entries()) {
    const migration = byVersion.get(Number(row.version));
    if (
      Number(row.version) !== index + 1 ||
      !migration ||
      row.filename !== migration.filename ||
      row.checksum !== migration.checksum
    ) {
      throw new Error(
        `Migration history drift detected at version ${String(row.version)}.`,
      );
    }
  }
}

async function verifyRequiredTriggers(client, migrations) {
  const expected = new Set(migrations.flatMap((migration) => migration.triggers));
  const result = await client.execute(
    "SELECT name FROM sqlite_schema WHERE type = 'trigger'",
  );
  const installed = new Set(result.rows.map((row) => String(row.name)));
  const missing = [...expected].filter((name) => !installed.has(name));

  if (missing.length > 0) {
    throw new Error(`Required database triggers are missing: ${missing.join(", ")}.`);
  }
}

export async function inspectDatabase(client, directory = defaultMigrationsDirectory) {
  const migrations = await loadMigrations(directory);
  const { rows: ledger } = await client.execute(
    "SELECT name FROM sqlite_schema WHERE type = 'table' AND name = 'schema_migrations'",
  );
  if (ledger.length) await verifyAppliedMigrations(client, migrations);
  const { rows } = ledger.length
    ? await client.execute("SELECT version FROM schema_migrations ORDER BY version")
    : { rows: [] };
  const applied = rows.map((row) => Number(row.version));
  await verifyRequiredTriggers(client, migrations.slice(0, applied.length));
  const { rows: violations } = await client.execute("PRAGMA foreign_key_check");
  if (violations.length) throw new Error("Database failed the foreign key check.");
  return { applied, pending: migrations.slice(applied.length).map(({ version }) => version), foreignKeyViolations: 0 };
}

export async function runMigrations(
  client,
  directory = defaultMigrationsDirectory,
  { singleStreamForeignKeys = false } = {},
) {
  await configureAndVerifyPragmas(client);
  await client.execute(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY CHECK (version > 0),
      filename TEXT NOT NULL UNIQUE,
      checksum TEXT NOT NULL
        CHECK (length(checksum) = 64 AND checksum NOT GLOB '*[^0-9a-f]*'),
      applied_at INTEGER NOT NULL CHECK (applied_at >= 0)
    ) STRICT
  `);

  const migrations = await loadMigrations(directory);
  await verifyAppliedMigrations(client, migrations);
  const appliedResult = await client.execute(
    "SELECT version FROM schema_migrations ORDER BY version",
  );
  const appliedVersions = new Set(
    appliedResult.rows.map((row) => Number(row.version)),
  );
  const newlyApplied = [];

  for (const migration of migrations) {
    if (appliedVersions.has(migration.version)) continue;

    if (migration.disableForeignKeys && singleStreamForeignKeys) {
      // Hrana may use a different connection for each standalone execute.
      // Keep the PRAGMA, table rebuild, validation and ledger on one stream.
      // Inserting version zero deliberately fails the ledger CHECK if a guard fails.
      let failure;
      try {
        await client.executeMultiple(`
        PRAGMA foreign_keys = OFF;
        BEGIN IMMEDIATE;
        INSERT INTO schema_migrations (version, filename, checksum, applied_at)
        SELECT CASE WHEN (SELECT foreign_keys FROM pragma_foreign_keys) = 0
                     AND (SELECT COALESCE(MAX(version), 0) FROM schema_migrations) = ${migration.version - 1}
                    THEN ${migration.version} ELSE 0 END,
               '${migration.filename}', '${migration.checksum}', ${Date.now()};
        ${migration.sql}
        INSERT INTO schema_migrations (version, filename, checksum, applied_at)
        SELECT 0, 'foreign-key-check', '${migration.checksum}', 0
        WHERE EXISTS (SELECT 1 FROM pragma_foreign_key_check);
        COMMIT;
        PRAGMA foreign_keys = ON;
        `);
      } catch (error) {
        failure = error;
      }
      try {
        // A failed SQLite sequence can return its connection with foreign_keys off.
        // A remote client closes the failed stream; verify the next connection too.
        await configureAndVerifyPragmas(client);
      } catch (error) {
        failure = failure
          ? new AggregateError([failure, error], `Migration ${migration.filename} failed and could not restore PRAGMAs.`)
          : error;
      }
      if (failure) throw failure;
      newlyApplied.push(migration.version);
      continue;
    }

    if (migration.disableForeignKeys) {
      await client.execute("PRAGMA foreign_keys = OFF");
      const state = await client.execute("PRAGMA foreign_keys");
      if (Number(state.rows[0]?.foreign_keys) !== 0) {
        throw new Error(
          `Could not suspend foreign key checks for ${migration.filename}.`,
        );
      }
    }

    let transaction;
    let failure;
    try {
      transaction = await client.transaction("write");
      await transaction.executeMultiple(migration.sql);
      await transaction.execute({
        sql: `
          INSERT INTO schema_migrations (version, filename, checksum, applied_at)
          VALUES (?, ?, ?, ?)
        `,
        args: [
          migration.version,
          migration.filename,
          migration.checksum,
          Date.now(),
        ],
      });

      const violations = await transaction.execute("PRAGMA foreign_key_check");
      if (violations.rows.length > 0) {
        throw new Error(
          `Foreign key violations appeared while applying ${migration.filename}.`,
        );
      }

      await transaction.commit();
      newlyApplied.push(migration.version);
    } catch (error) {
      failure = error;
      if (transaction) {
        try {
          await transaction.rollback();
        } catch (rollbackError) {
          failure = new AggregateError(
            [error, rollbackError],
            `Migration ${migration.filename} failed and rollback also failed.`,
          );
        }
      }
    }

    if (migration.disableForeignKeys) {
      try {
        await client.execute("PRAGMA foreign_keys = ON");
        const state = await client.execute("PRAGMA foreign_keys");
        if (Number(state.rows[0]?.foreign_keys) !== 1) {
          throw new Error("Foreign key enforcement could not be restored.");
        }
      } catch (restoreError) {
        failure = failure
          ? new AggregateError(
              [failure, restoreError],
              `Migration ${migration.filename} failed to restore foreign keys.`,
            )
          : restoreError;
      }
    }
    if (failure) throw failure;
  }

  await verifyRequiredTriggers(client, migrations);
  const finalForeignKeyCheck = await client.execute("PRAGMA foreign_key_check");
  if (finalForeignKeyCheck.rows.length > 0) {
    throw new Error("The database contains foreign key violations.");
  }

  return newlyApplied;
}
