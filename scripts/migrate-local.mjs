import { openDisposableDatabase } from "./db/local-database.mjs";
import { runMigrations } from "./db/migrator.mjs";

function databaseArgument(argumentsList) {
  if (
    argumentsList.length !== 2 ||
    argumentsList[0] !== "--database" ||
    !argumentsList[1]
  ) {
    throw new Error(
      "Usage: node scripts/migrate-local.mjs --database <absolute-temp-file-path>",
    );
  }
  return argumentsList[1];
}

const client = openDisposableDatabase(databaseArgument(process.argv.slice(2)));
try {
  const versions = await runMigrations(client);
  console.log(
    versions.length > 0
      ? `Applied migrations: ${versions.join(", ")}.`
      : "Database is already up to date.",
  );
} catch (error) {
  const message =
    error instanceof Error ? error.message : "Unknown migration failure.";
  console.error(`Local migration failed: ${message}`);
  process.exitCode = 1;
} finally {
  client.close();
}
