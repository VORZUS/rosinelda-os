import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { openDisposableDatabase } from "./local-database.mjs";
import { runMigrations } from "./migrator.mjs";
import { seedDemoData } from "./seed.mjs";
import { importDocumentedCatalog } from "../../src/server/catalog/import.mjs";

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
  const catalogPath = fileURLToPath(
    new URL("../../src/data/catalog.json", import.meta.url),
  );
  const catalog = JSON.parse(await readFile(catalogPath, "utf8"));
  const importedCatalog = await importDocumentedCatalog(client, catalog, {
    actorUserId: "admin-qa",
  });
  console.log(
    JSON.stringify(
      { migrations, seed, importedCatalog, databasePath },
      null,
      2,
    ),
  );
} finally {
  client.close();
}
