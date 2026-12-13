import "server-only";

import type { Client } from "@libsql/client";

export async function getPublicContent(client: Client, now = Date.now()) {
  const [announcement, promotions] = await Promise.all([
    client.execute(`
      SELECT p.title, b.content_json FROM site_pages p JOIN site_page_blocks b ON b.page_id = p.id
      WHERE p.slug = 'home-announcement' AND p.state = 'PUBLISHED'
        AND b.block_key = 'announcement' AND b.active = 1
    `),
    client.execute({
      sql: "SELECT id, title, body, product_id, hero_asset_id, starts_at, ends_at FROM promotions WHERE state = 'PUBLISHED' AND starts_at <= ? AND ends_at > ? ORDER BY starts_at, priority, id LIMIT 12",
      args: [now, now],
    }),
  ]);
  const row = announcement.rows[0];
  return {
    announcement: row ? { title: String(row.title), body: String((JSON.parse(String(row.content_json)) as { body?: string }).body ?? "") } : null,
    promotions: promotions.rows.map((item) => ({
      id: String(item.id), title: String(item.title), description: String(item.body),
      productId: item.product_id == null ? null : String(item.product_id),
      assetId: item.hero_asset_id == null ? null : String(item.hero_asset_id),
      startsAt: new Date(Number(item.starts_at)).toISOString(), endsAt: new Date(Number(item.ends_at)).toISOString(),
    })),
  };
}
