import type { Client } from "@libsql/client";

export function importDocumentedCatalog(
  client: Client,
  input: unknown,
  options?: { actorUserId?: string; now?: number },
): Promise<{
  categoriesInserted: number;
  productsInserted: number;
  categoriesUnchanged: number;
  productsUnchanged: number;
}>;
