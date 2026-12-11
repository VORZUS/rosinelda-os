import { randomUUID } from "node:crypto";
import { z } from "zod";

import { createServerDatabaseClient } from "@/server/db/client";
import { jsonResponse } from "@/server/auth/http";
import { authorizeCatalogAdmin, catalogHttpError, readCatalogBody } from "@/server/catalog/http";

const promotionSchema = z.object({
  title: z.string().trim().min(2).max(100),
  description: z.string().trim().min(2).max(800),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
});

export async function GET(request: Request) {
  const access = await authorizeCatalogAdmin(request);
  if (!access.ok) return access.response;
  try {
    const client = await createServerDatabaseClient();
    const result = await client.execute("SELECT id, slug, title, body, starts_at, ends_at, state FROM promotions ORDER BY starts_at DESC, id");
    return jsonResponse({ data: { promotions: result.rows.map((row) => ({
      id: String(row.id), slug: String(row.slug), title: String(row.title), description: String(row.body),
      startsAt: new Date(Number(row.starts_at)).toISOString(), endsAt: new Date(Number(row.ends_at)).toISOString(),
      status: String(row.state),
    })) } });
  } catch (error) { return catalogHttpError(error); }
}

export async function POST(request: Request) {
  const access = await authorizeCatalogAdmin(request, true);
  if (!access.ok) return access.response;
  const body = await readCatalogBody(request, promotionSchema);
  if (!body.ok) return body.response;
  const startsAt = Date.parse(body.data.startsAt);
  const endsAt = Date.parse(body.data.endsAt);
  if (endsAt <= startsAt) return jsonResponse({ error: { code: "INVALID_DATE_RANGE", message: "La fecha final debe ser posterior a la inicial." } }, 422);
  try {
    const client = await createServerDatabaseClient();
    const id = randomUUID();
    const now = Date.now();
    const baseSlug = body.data.title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 96) || "promocion";
    await client.execute({
      sql: "INSERT INTO promotions (id, slug, title, body, starts_at, ends_at, state, priority, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'DRAFT', 0, ?, ?)",
      args: [id, `${baseSlug}-${id.slice(0, 8)}`, body.data.title, body.data.description, startsAt, endsAt, access.actor.userId, now],
    });
    return jsonResponse({ data: { id } }, 201);
  } catch (error) { return catalogHttpError(error); }
}
