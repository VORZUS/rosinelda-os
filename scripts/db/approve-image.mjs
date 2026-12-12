import { createHash, randomUUID } from "node:crypto";
import { get } from "@vercel/blob";
import { openMaintenanceTarget } from "./maintenance-target.mjs";

let target;
try {
  const [flag, id, adminId, ...destination] = process.argv.slice(2);
  if (flag !== "--confirm-approved-asset" || !/^[a-zA-Z0-9_-]{1,128}$/.test(id ?? "") ||
      !adminId || destination[0] !== "--remote" || !process.env.BLOB_STORE_ID) {
    throw new Error("Approval requires an explicit authorized Turso and private Blob target.");
  }
  target = openMaintenanceTarget(destination);
  const { rows: [asset] } = await target.client.execute({
    sql: `SELECT m.blob_pathname, m.size_bytes, json_extract(a.detail_json, '$.sha256') AS sha256
          FROM media_assets m JOIN admin_audit a ON a.entity_id = m.id AND a.action = 'MEDIA_REGISTER'
          WHERE m.id = ? AND m.state = 'STAGED' AND m.content_type = 'image/webp'
          ORDER BY a.created_at DESC LIMIT 1`,
    args: [id],
  });
  if (!asset || typeof asset.blob_pathname !== "string" ||
      !/^rosinelda\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.webp$/.test(asset.blob_pathname)) {
    throw new Error("Invalid staged image.");
  }
  const result = await get(asset.blob_pathname, { access: "private", storeId: process.env.BLOB_STORE_ID, useCache: false });
  if (result?.statusCode !== 200) throw new Error("Private image unavailable.");
  if (result.blob.pathname !== asset.blob_pathname || result.blob.size !== asset.size_bytes ||
      result.blob.contentType !== "image/webp") {
    await result.stream.cancel();
    throw new Error("Private image metadata differs.");
  }
  const hash = createHash("sha256");
  let count = 0;
  for await (const chunk of result.stream) {
    count += chunk.byteLength;
    if (count > Number(asset.size_bytes)) throw new Error("Private image exceeds registered size.");
    hash.update(chunk);
  }
  if (count !== asset.size_bytes || hash.digest("hex") !== asset.sha256) throw new Error("Private image hash differs.");

  const tx = await target.client.transaction("write");
  try {
    const now = Date.now();
    const update = await tx.execute({
      sql: `UPDATE media_assets SET state = 'PUBLISHED', published_by = ?, published_at = ?
            WHERE id = ? AND state = 'STAGED' AND blob_pathname = ? AND size_bytes = ?`,
      args: [adminId, now, id, asset.blob_pathname, asset.size_bytes],
    });
    if (update.rowsAffected !== 1) throw new Error("The staged image changed.");
    await tx.execute({
      sql: `INSERT INTO admin_audit (id, actor_user_id, action, entity_type, entity_id, created_at)
            VALUES (?, ?, 'MEDIA_PUBLISH', 'media', ?, ?)`,
      args: [randomUUID(), adminId, id, now],
    });
    await tx.commit();
  } finally {
    tx.close();
  }
  console.log("Approved image is available to associate with an active product.");
} catch {
  console.error("Could not approve image. Verify the authorized Turso target, Blob store, staged asset and ADMIN identity.");
  process.exitCode = 1;
} finally {
  target?.client.close();
}
