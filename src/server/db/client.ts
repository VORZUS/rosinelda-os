import "server-only";

import { createClient, type Client } from "@libsql/client";
import { openDisposableDatabase } from "./local-database.mjs";

let sharedClient: Client | undefined;
let connecting: Promise<Client> | undefined;

async function connectServerDatabase(): Promise<Client> {
  const localDatabasePath = process.env.ROSI_LOCAL_DATABASE_PATH;
  let client: Client;

  if (localDatabasePath) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Disposable local databases are disabled in production.");
    }
    client = openDisposableDatabase(localDatabasePath);
  } else {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;

  if (!url || !authToken) {
    throw new Error("Turso server configuration is missing.");
  }
  if (!url.startsWith("libsql://")) {
    throw new Error("The server database URL must use the libsql protocol.");
  }

    client = createClient({ url, authToken, intMode: "number" });
  }

  try {
    await client.execute("PRAGMA foreign_keys = ON");
    await client.execute("PRAGMA recursive_triggers = ON");

    const foreignKeys = await client.execute("PRAGMA foreign_keys");
    const recursiveTriggers = await client.execute("PRAGMA recursive_triggers");

    if (Number(foreignKeys.rows[0]?.foreign_keys) !== 1) {
      throw new Error("Database foreign key enforcement is not enabled.");
    }
    if (Number(recursiveTriggers.rows[0]?.recursive_triggers) !== 1) {
      throw new Error("Database recursive triggers are not enabled.");
    }

    return client;
  } catch (error) {
    client.close();
    throw error;
  }
}

export async function createServerDatabaseClient(): Promise<Client> {
  if (sharedClient) return sharedClient;
  if (connecting) return connecting;

  connecting = connectServerDatabase();
  try {
    sharedClient = await connecting;
    return sharedClient;
  } finally {
    connecting = undefined;
  }
}
