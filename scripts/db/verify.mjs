import { openMaintenanceTarget } from "./maintenance-target.mjs";
import { inspectDatabase } from "./migrator.mjs";

let target;
try {
  target = openMaintenanceTarget(process.argv.slice(2));
  console.log(JSON.stringify(await inspectDatabase(target.client)));
} catch {
  console.error("Database verification failed. Check the authorized target, migration checksums and foreign keys.");
  process.exitCode = 1;
} finally {
  target?.client.close();
}
