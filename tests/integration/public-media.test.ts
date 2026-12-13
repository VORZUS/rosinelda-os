import { createClient } from "@libsql/client";
import sharp from "sharp";
import { expect, it, vi } from "vitest";
import { runMigrations } from "../../scripts/db/migrator.mjs";
import { seedDemoData } from "../../scripts/db/seed.mjs";
import { createProduct, listSellableProducts, updateProduct, updateProductRecipe } from "../../src/server/catalog/management";
import { DatabaseCatalogRepository } from "../../src/server/catalog/repository";
import { servePublicImage } from "../../src/server/media/public-image";
import { GET } from "../../src/app/api/v1/media/[assetId]/route";

const provider = vi.hoisted(() => ({ database: vi.fn(), get: vi.fn() }));
vi.mock("../../src/server/db/client", () => ({ createServerDatabaseClient: provider.database }));
vi.mock("@vercel/blob", () => ({ get: provider.get }));
vi.mock("next/server", () => ({ connection: vi.fn().mockResolvedValue(undefined) }));

it("serves only vetted images attached to active public products", async () => {
  const client = createClient({ url: "file::memory:" });
  const now = Date.UTC(2026, 11, 12, 10);
  const png = await sharp({ create: { width: 12, height: 12, channels: 3, background: "#61340E" } }).png().toBuffer();
  const admin = { sessionId: "media-admin", userId: "admin-qa", role: "ADMIN" as const,
    loginIdentifier: "admin@example.test", expiresAt: now + 60_000 };
  try {
    await runMigrations(client);
    await seedDemoData(client);
    await client.execute("INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
      [admin.sessionId, new Uint8Array(32).fill(4), admin.userId, now, admin.expiresAt]);
    for (const [id, pathname] of [["published", "rosinelda/qa/cup.png"], ["staged", "rosinelda/qa/staged.png"]]) {
      await client.execute("INSERT INTO media_assets (id, blob_pathname, content_type, size_bytes, created_by, created_at) VALUES (?, ?, 'image/png', ?, ?, ?)",
        [id, pathname, png.byteLength, admin.userId, now]);
    }
    await client.execute("UPDATE media_assets SET state = 'PUBLISHED', published_by = ?, published_at = ? WHERE id = 'published'",
      [admin.userId, now]);
    const product = { sku: "QA-MEDIA", slug: "qa-media", name: "Copa ficticia con imagen",
      categoryId: "qa-copas", description: "", priceCents: 300, catalogState: "ACTIVE" as const };
    await expect(createProduct(client, admin, { ...product, imageAssetId: "staged" }, now))
      .rejects.toMatchObject({ code: "INVALID_MEDIA" });
    const created = await createProduct(client, admin, { ...product, imageAssetId: "published" }, now);
    await updateProductRecipe(client, admin, created.id, { components: [{ inventoryItemId: "I-BASE", quantity: 1 }] }, now);
    await updateProduct(client, admin, created.id, { sellable: true }, now);
    vi.stubEnv("ROSI_BLOB_PUBLIC_MEDIA", "1");
    const catalog = new DatabaseCatalogRepository(async () => client);
    for (let read = 0; read < 2; read++) {
      const matches = (await catalog.getCatalogSnapshot()).products.filter(item => item.id === created.id);
      expect(matches).toHaveLength(1);
      expect(await catalog.getProductBySlug(created.slug))
        .toMatchObject({ imageUrl: "/api/v1/media/published", mediaStatus: "publicado", priceCents: 300 });
      expect((await listSellableProducts(client)).find(item => item.id === created.id))
        .toMatchObject({ imageUrl: "/api/v1/media/published", priceCents: 300, available: true });
    }
    const fetchImage = vi.fn(async (pathname: string) => ({
      pathname, size: png.byteLength, contentType: "image/png",
      stream: new Blob([new Uint8Array(png)]).stream(),
    }));
    provider.database.mockResolvedValue(client);
    provider.get.mockImplementation(async (pathname: string) => {
      const { stream, ...blob } = await fetchImage(pathname);
      return { statusCode: 200, stream, blob };
    });
    const request = (assetId: string) => GET(new Request("http://localhost/api/v1/media/" + assetId),
      { params: Promise.resolve({ assetId }) });
    for (const id of ["staged", "unknown", "../published"]) {
      expect((await request(id)).status).toBe(404);
    }
    expect(fetchImage).not.toHaveBeenCalled();
    const response = await request("published");
    expect(response.status).toBe(200);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array(png));
    expect(provider.get).toHaveBeenCalledWith("rosinelda/qa/cup.png", expect.objectContaining({ access: "private" }));
    expect((await servePublicImage(client, "published", async pathname => ({
      pathname, size: png.byteLength, contentType: "image/png",
      stream: new Blob([new Uint8Array(png.byteLength)]).stream(),
    }))).status).toBe(404);
    expect((await servePublicImage(client, "published", async () => null)).status).toBe(404);
  } finally {
    vi.unstubAllEnvs();
    client.close();
  }
});
