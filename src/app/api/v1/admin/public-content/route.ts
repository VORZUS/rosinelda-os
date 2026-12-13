import { z } from "zod";

import { createServerDatabaseClient } from "@/server/db/client";
import { jsonResponse } from "@/server/auth/http";
import { authorizeCatalogAdmin, catalogHttpError, readCatalogBody } from "@/server/catalog/http";

const contentSchema = z.object({
  title: z.string().trim().min(2).max(100),
  body: z.string().trim().min(2).max(1000),
  published: z.boolean(),
});

export async function GET(request: Request) {
  const access = await authorizeCatalogAdmin(request);
  if (!access.ok) return access.response;
  try {
    const client = await createServerDatabaseClient();
    const result = await client.execute(`
      SELECT p.title, b.content_json, p.state, p.updated_at
      FROM site_pages p JOIN site_page_blocks b ON b.page_id = p.id
      WHERE p.slug = 'home-announcement' AND b.block_key = 'announcement' AND b.active = 1
    `);
    const row = result.rows[0];
    return jsonResponse({ data: { content: row ? {
      title: String(row.title), body: String((JSON.parse(String(row.content_json)) as { body?: string }).body ?? ""), published: row.state === "PUBLISHED",
      updatedAt: new Date(Number(row.updated_at)).toISOString(),
    } : null } });
  } catch (error) { return catalogHttpError(error); }
}

export async function PUT(request: Request) {
  const access = await authorizeCatalogAdmin(request, true);
  if (!access.ok) return access.response;
  const body = await readCatalogBody(request, contentSchema);
  if (!body.ok) return body.response;
  try {
    const client = await createServerDatabaseClient();
    const transaction = await client.transaction("write");
    try {
      const now = Date.now();
      const id = "home-announcement";
      await transaction.execute({
        sql: `INSERT INTO site_pages (id, slug, title, state, published_at, updated_by, updated_at)
          VALUES (?, 'home-announcement', ?, ?, ?, ?, ?)
          ON CONFLICT(slug) DO UPDATE SET title = excluded.title, state = excluded.state,
            published_at = CASE WHEN excluded.state = 'PUBLISHED'
              THEN COALESCE(site_pages.published_at, excluded.published_at) ELSE NULL END,
            updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
        args: [id, body.data.title, body.data.published ? "PUBLISHED" : "DRAFT", body.data.published ? now : null, access.actor.userId, now],
      });
      const page = await transaction.execute({
        sql: "SELECT id FROM site_pages WHERE slug = 'home-announcement'",
      });
      const pageId = String(page.rows[0]?.id ?? id);
      await transaction.execute({
        sql: `INSERT INTO site_page_blocks (id, page_id, block_key, block_type, sort_order, active, content_json)
          VALUES ('home-announcement-block', ?, 'announcement', 'TEXT', 0, 1, ?)
          ON CONFLICT(page_id, block_key) DO UPDATE SET active = 1, content_json = excluded.content_json`,
        args: [pageId, JSON.stringify({ body: body.data.body })],
      });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    } finally { transaction.close(); }
    return jsonResponse({ data: { saved: true } });
  } catch (error) { return catalogHttpError(error); }
}
