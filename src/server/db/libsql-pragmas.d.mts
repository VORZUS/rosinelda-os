import type { Client } from "@libsql/client";

export function configureAndVerifyPragmas(client: Client): Promise<void>;
export function withTransactionPragmas(client: Client): Client;
