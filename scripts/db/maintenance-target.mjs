import { createClient } from "@libsql/client";
import { openDisposableDatabase } from "./local-database.mjs";
import { withTransactionPragmas } from "../../src/server/db/libsql-pragmas.mjs";

export function openMaintenanceTarget(args, env = process.env) {
  if (args.length === 2 && args[0] === "--database") {
    return { client: openDisposableDatabase(args[1]), remote: false };
  }

  const url = env.TURSO_DATABASE_URL;
  if (args.length !== 3 || args[0] !== "--remote" ||
      args[1] !== "--confirm-target" || !url || args[2] !== url) {
    throw new Error("Use --database <disposable temp file> or --remote --confirm-target <exact TURSO_DATABASE_URL>.");
  }

  const target = new URL(url);
  if (target.protocol !== "libsql:" || !target.hostname || target.username ||
      target.password || target.search || target.hash || !["", "/"].includes(target.pathname) ||
      !env.TURSO_AUTH_TOKEN?.trim()) {
    throw new Error("Remote target or server token configuration is invalid.");
  }

  return {
    client: withTransactionPragmas(createClient({ url, authToken: env.TURSO_AUTH_TOKEN, intMode: "number" })),
    remote: true,
  };
}
