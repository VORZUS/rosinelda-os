import { connection } from "next/server";

import { createServerDatabaseClient } from "@/server/db/client";
import { jsonResponse } from "@/server/auth/http";
import { getPublicContent } from "@/server/dashboard/public-content";

export async function GET() {
  await connection();
  try {
    const client = await createServerDatabaseClient();
    const content = await getPublicContent(client);
    return jsonResponse({ data: content });
  } catch {
    return jsonResponse({ data: { announcement: null, promotions: [] } });
  }
}
