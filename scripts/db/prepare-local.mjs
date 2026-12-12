
import { openDisposableDatabase } from "./local-database.mjs";
import { runMigrations } from "./migrator.mjs";
import { seedDemoData } from "./seed.mjs";

const databasePath = process.argv[2];
if (!databasePath) {
  throw new Error(
    "Usage: node scripts/db/prepare-local.mjs <absolute-path-under-os-temp>",
  );
}

const client = openDisposableDatabase(databasePath);
try {
  const migrations = await runMigrations(client);
  const seed = await seedDemoData(client);
  console.log(
    JSON.stringify(
      { migrations, seed, databasePath },
      null,
      2,
    ),
  );
} finally {
  client.close();
}
