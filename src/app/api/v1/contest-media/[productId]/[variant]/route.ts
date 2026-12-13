import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import manifest from "@/lib/media/contest-release.json";
import { isLocalContestMediaEnabled } from "@/lib/media/local-contest-media";
import { createServerDatabaseClient } from "@/server/db/client";

type Derivative = { bytes: number; type: string; sha256: string };
type MediaEntry = { assets: Record<string, Derivative> };
const approved: Record<string, MediaEntry> = manifest;
const common = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
const unavailable = () => new Response(null, { status: 404, headers: { ...common, "Cache-Control": "no-store" } });

async function localBrand(variant: string, asset: Derivative) {
  const file = variant === "logo"
    ? path.resolve("..", "recursos", "vibe-pack", "rosinelda_logo_Color.svg")
    : variant === "pailo" ? process.env.ROSI_LOCAL_PAILO_PATH : undefined;
  if (!file) return unavailable();
  try {
    const bytes = await readFile(/* turbopackIgnore: true */ file);
    if (bytes.length !== asset.bytes || createHash("sha256").update(bytes).digest("hex") !== asset.sha256) return unavailable();
    return new Response(new Uint8Array(bytes), { headers: {
      ...common, "Content-Type": asset.type, "Content-Length": String(bytes.length), "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    } });
  } catch {
    return unavailable();
  }
}

export async function GET(request: Request, { params }: { params: Promise<{productId: string; variant: string}> }) {
  const { productId, variant } = await params;
  if (!Object.hasOwn(approved, productId)) return unavailable();
  const { assets } = approved[productId];
  if (!Object.hasOwn(assets, variant)) return unavailable();
  const asset = assets[variant];
  if (productId === "brand" && isLocalContestMediaEnabled() &&
      ["127.0.0.1", "localhost", "[::1]"].includes(new URL(request.url).hostname)) {
    return localBrand(variant, asset);
  }
  if (process.env.ROSI_BLOB_PUBLIC_MEDIA !== "1") return unavailable();
  const store = process.env.BLOB_STORE_ID?.match(/^store_([a-zA-Z0-9]+)$/)?.[1]?.toLowerCase();
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!store || !token) return unavailable();
  await connection();
  try {
    if (productId !== "brand") {
      const client = await createServerDatabaseClient();
      const { rows } = await client.execute({
        sql: `SELECT 1 FROM products p JOIN categories c ON c.id=p.category_id
              WHERE p.id=? AND p.source_kind='DOCUMENTED' AND p.catalog_state='ACTIVE'
              AND c.status IN ('ACTIVE','PROPOSED')
              AND (? NOT LIKE 'photo-%' OR EXISTS (
                SELECT 1 FROM media_assets m WHERE m.id=p.image_asset_id AND m.id=? AND m.state='PUBLISHED'
              ))`,
        args: [productId, variant, "vibe-" + productId],
      });
      if (rows.length !== 1) return unavailable();
    }
    const extension = asset.type === "image/webp" ? "webp" : asset.type === "video/mp4" ? "mp4" : "svg";
    const pathname = `rosinelda/vibethon-2026/${productId}/${variant}-${asset.sha256.slice(0, 16)}.${extension}`;
    const headers = new Headers({ Authorization: "Bearer " + token, "Accept-Encoding": "identity" });
    const range = request.headers.get("range");
    if (asset.type === "video/mp4" && range !== null) {
      if (!/^bytes=(?:[0-9]{1,10}-[0-9]{0,10}|-[0-9]{1,10})$/.test(range)) {
        return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + asset.bytes } });
      }
      headers.set("Range", range);
    }
    const fromBlob = await fetch(`https://${store}.private.blob.vercel-storage.com/${pathname}`, {
      headers, redirect: "error", cache: "no-store", signal: request.signal,
    });
    const responseHeaders = new Headers({
      ...common, "Content-Type": asset.type, "Cache-Control": "private, max-age=300",
      ...(asset.type === "image/svg+xml" ? { "Content-Security-Policy": "default-src 'none'; sandbox" } : {}),
    });
    if (fromBlob.status === 416 && headers.has("Range")) {
      await fromBlob.body?.cancel();
      responseHeaders.set("Content-Range", "bytes */" + asset.bytes);
      return new Response(null, { status: 416, headers: responseHeaders });
    }
    const length = Number(fromBlob.headers.get("content-length"));
    const contentRange = fromBlob.headers.get("content-range");
    const interval = contentRange && /^bytes (\d+)-(\d+)\/(\d+)$/.exec(contentRange);
    const partial = fromBlob.status === 206 && headers.has("Range") && interval &&
      Number(interval[3]) === asset.bytes && Number(interval[2]) < asset.bytes &&
      Number(interval[2]) - Number(interval[1]) + 1 === length;
    if ((headers.has("Range") && !partial) || fromBlob.headers.get("content-type")?.split(";")[0].trim() !== asset.type ||
        !Number.isSafeInteger(length) || length < 1 ||
        !(partial || (fromBlob.status === 200 && length === asset.bytes))) {
      await fromBlob.body?.cancel();
      return unavailable();
    }
    responseHeaders.set("Content-Length", String(length));
    if (asset.type === "video/mp4") responseHeaders.set("Accept-Ranges", "bytes");
    if (partial && contentRange) responseHeaders.set("Content-Range", contentRange);
    if (asset.type === "image/svg+xml") {
      const bytes = await fromBlob.arrayBuffer();
      if (createHash("sha256").update(Buffer.from(bytes)).digest("hex") !== asset.sha256) return unavailable();
      return new Response(bytes, { headers: responseHeaders });
    }
    return new Response(fromBlob.body, { status: fromBlob.status, headers: responseHeaders });
  } catch {
    return unavailable();
  }
}
