import { createFirstAdmin } from "./first-admin.mjs";
import { openMaintenanceTarget } from "./maintenance-target.mjs";

let target;
try {
  const [option, login, ...targetArgs] = process.argv.slice(2);
  if (option !== "--login" || !login || process.stdin.isTTY) throw new Error("Invalid invocation.");
  target = openMaintenanceTarget(targetArgs);
  let password = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) {
    password += chunk;
    if (password.length > 130) throw new Error("Invalid input.");
  }
  password = password.replace(/\r?\n$/, "");
  if (/[\r\n\0]/u.test(password)) throw new Error("Invalid input.");
  await createFirstAdmin(target.client, login, password, { remote: target.remote });
  console.log("First administrator created.");
} catch {
  console.error("Administrator creation stopped. Confirm the migrated target, empty users table and password supplied via stdin. Usage: node scripts/db/bootstrap-admin.mjs --login <identifier> <target options>.");
  process.exitCode = 1;
} finally {
  target?.client.close();
}
