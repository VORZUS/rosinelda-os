import "server-only";

import type { Client } from "@libsql/client";
import sharp from "sharp";
import { mediaIdPattern } from "../../lib/media/public-image";

const formats: Record<string, string> = {
  "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp", "image/avif": "heif",
};
const maxBytes = 5_000_000;
const pathnamePattern = /^rosinelda\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:jpe?g|png|webp|avif)$/;
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

export function unavailableImage() {
  return new Response(null, { status: 404, headers });
}

type PrivateImage = {
  stream: ReadableStream<Uint8Array>;
  pathname: string;
  size: number;
  contentType: string;
};

export async function servePublicImage(
  client: Client,
  id: string,
  readPrivateImage: (pathname: string) => Promise<PrivateImage | null>,
) {
  if (!mediaIdPattern.test(id)) return unavailableImage();
  const { rows: [asset] } = await client.execute({
    sql: `SELECT m.blob_pathname, m.content_type, m.size_bytes
          FROM media_assets m WHERE m.id = ? AND m.state = 'PUBLISHED'
          AND EXISTS (
            SELECT 1 FROM products p JOIN categories c ON c.id = p.category_id
            WHERE p.image_asset_id = m.id AND p.catalog_state = 'ACTIVE'
              AND p.source_kind <> 'SYNTHETIC' AND c.status IN ('ACTIVE', 'PROPOSED')
          )`,
    args: [id],
  });
  if (!asset) return unavailableImage();
  const pathname = String(asset.blob_pathname);
  const mime = String(asset.content_type);
  const size = Number(asset.size_bytes);
  if (pathname.length > 512 || !pathnamePattern.test(pathname) ||
      !Object.hasOwn(formats, mime) || !Number.isSafeInteger(size) || size < 1 || size > maxBytes) {
    return unavailableImage();
  }
  const blob = await readPrivateImage(pathname);
  if (!blob) return unavailableImage();
  if (blob.pathname !== pathname || blob.contentType !== mime || blob.size !== size) {
    await blob.stream.cancel();
    return unavailableImage();
  }
  const bytes = new Uint8Array(size);
  const reader = blob.stream.getReader();
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > size - offset) {
        await reader.cancel();
        return unavailableImage();
      }
      bytes.set(value, offset);
      offset += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  if (offset !== size) return unavailableImage();
  const metadata = await sharp(bytes, { limitInputPixels: 16_000_000 }).metadata().catch(() => null);
  if (metadata?.format !== formats[mime] || !metadata.width || !metadata.height ||
      metadata.width * metadata.height > 16_000_000 ||
      (mime === "image/avif" && metadata.compression !== "av1")) return unavailableImage();
  return new Response(bytes, { headers: { ...headers, "Content-Type": mime, "Content-Length": String(size) } });
}
