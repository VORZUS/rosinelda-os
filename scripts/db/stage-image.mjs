import { createHash, randomUUID } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import sharp from "sharp";
import { openMaintenanceTarget } from "./maintenance-target.mjs";

let target;
try {
  const [file, hash, id, pathname, adminId, ...destination] = process.argv.slice(2);
  if (!file || !/^[a-f0-9]{64}$/.test(hash ?? "") ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(id ?? "") || !adminId ||
      !/^rosinelda\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.webp$/.test(pathname ?? "") ||
      pathname.length > 512) throw new Error("Invalid image registration arguments.");

  const info = await stat(file);
  if (!info.isFile() || info.size < 1 || info.size > 5_000_000) throw new Error("Invalid size.");
  const bytes = await readFile(file);
  const image = await sharp(bytes, { limitInputPixels: 16_000_000 }).metadata();
  if (createHash("sha256").update(bytes).digest("hex") !== hash || image.format !== "webp" ||
      !image.width || !image.height || image.width * image.height > 16_000_000) throw new Error("Invalid derivative.");

  target = openMaintenanceTarget(destination);
  const now = Date.now();
  await target.client.batch([
    {
      sql: `INSERT INTO media_assets (id, blob_pathname, content_type, size_bytes, created_by, created_at)
            VALUES (?, ?, 'image/webp', ?, ?, ?)`,
      args: [id, pathname, bytes.length, adminId, now],
    },
    {
      sql: `INSERT INTO admin_audit (id, actor_user_id, action, entity_type, entity_id, detail_json, created_at)
            VALUES (?, ?, 'MEDIA_REGISTER', 'media', ?, ?, ?)`,
      args: [randomUUID(), adminId, id, JSON.stringify({ sha256: hash }), now],
    },
  ], "write");
  console.log("Image registered as STAGED.");
} catch {
  console.error("Could not stage image. Usage: node scripts/db/stage-image.mjs <file.webp> <approved SHA-256> <asset ID> <private pathname> <ADMIN ID> <database target options>");
  process.exitCode = 1;
} finally {
  target?.client.close();
}
