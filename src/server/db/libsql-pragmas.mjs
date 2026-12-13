async function verifyForeignKeys(connection) {
  const foreignKeys = await connection.execute("PRAGMA foreign_keys");
  if (Number(foreignKeys.rows[0]?.foreign_keys) !== 1) {
    throw new Error("SQLite foreign key enforcement is not enabled.");
  }
}

export async function configureAndVerifyPragmas(client) {
  if (client.protocol === "file") {
    await client.execute("PRAGMA foreign_keys = ON");
    await client.execute("PRAGMA recursive_triggers = ON");
    const recursiveTriggers = await client.execute("PRAGMA recursive_triggers");
    if (Number(recursiveTriggers.rows[0]?.recursive_triggers) !== 1) {
      throw new Error("SQLite recursive triggers are not enabled.");
    }
  }
  // Turso Cloud enables foreign keys by default and rejects writes to recursive_triggers.
  // The schema uses chains of distinct triggers and does not require self-recursion.
  await verifyForeignKeys(client);
}

export function withTransactionPragmas(client) {
  async function transaction(mode) {
    const tx = await client.transaction(mode);
    try {
      await verifyForeignKeys(tx);
      return tx;
    } catch (error) {
      tx.close();
      throw error;
    }
  }

  return new Proxy(client, {
    get(target, name) {
      if (name === "transaction") return transaction;
      const value = Reflect.get(target, name, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
