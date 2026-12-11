import { openDisposableDatabase } from "./db/local-database.mjs";
import { runMigrations } from "./db/migrator.mjs";
import { seedDemoData } from "./db/seed.mjs";

function databaseArgument(argumentsList) {
  if (
    argumentsList.length !== 2 ||
    argumentsList[0] !== "--database" ||
    !argumentsList[1]
  ) {
    throw new Error(
      "Usage: node scripts/seed-demo.mjs --database <absolute-temp-file-path>",
    );
  }
  return argumentsList[1];
}

const client = openDisposableDatabase(databaseArgument(process.argv.slice(2)));
try {
  await runMigrations(client);
  const result = await seedDemoData(client);
  console.log(
    result.seeded
      ? `Seeded ${result.productCount} synthetic QA products.`
      : `Synthetic QA seed already present (${result.productCount} products).`,
  );
} catch (error) {
  const message =
    error instanceof Error ? error.message : "Unknown seed failure.";
  console.error(`Local demo seed failed: ${message}`);
  process.exitCode = 1;
} finally {
  client.close();
}
