import { openMaintenanceTarget } from "./maintenance-target.mjs";
import { runMigrations } from "./migrator.mjs";

let target;
try {
  target = openMaintenanceTarget(process.argv.slice(2));
  const applied = await runMigrations(target.client, undefined, {
    singleStreamForeignKeys: target.remote,
  });
  console.log(applied.length ? `Applied migrations: ${applied.join(", ")}.` : "Database is up to date.");
} catch (error) {
  const code = typeof error?.code === "string" && /^[A-Z][A-Z0-9_]{0,49}$/.test(error.code)
    ? error.code : "INVARIANT";
  console.error(`Migration diagnostic: ${code}.`);
  console.error("Migration stopped. Check the target, schema history and foreign keys before retrying. Usage: node scripts/db/migrate.mjs --database <temp file> or --remote --confirm-target <database URL>.");
  process.exitCode = 1;
} finally {
  target?.client.close();
}
