import { createReadStream } from "node:fs";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

import { NextRequest, NextResponse } from "next/server";

import { isLocalContestMediaEnabled } from "@/lib/media/local-contest-media";
import { localReadFault } from "@/server/qa/read-fault";

type LocalMediaIndex = {
  photos: Array<{
    id: string;
    productId: string;
    variants: Array<{ path: string; width: number; height: number }>;
  }>;
  videos: Array<{
    id: string;
    source: { file: string; bytes: number; mime: string };
  }>;
};

const resourceRoot = path.resolve(process.cwd(), "..", "recursos");
const mediaRoot = path.join(resourceRoot, "media-optimized");
const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

function unavailable() {
  return new NextResponse(null, {
    status: 404,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    },
  });
}

function requestIsLocal(request: NextRequest) {
  return isLocalContestMediaEnabled() && loopbackHosts.has(request.nextUrl.hostname);
}

async function readIndex() {
  const indexPath = path.join(mediaRoot, "contest-media-index.json");
  return JSON.parse(await readFile(indexPath, "utf8")) as LocalMediaIndex;
}

async function safeResourcePath(root: string, relativePath: string) {
  try {
    if (path.isAbsolute(relativePath)) return null;
    const rootPath = await realpath(root);
    const candidate = await realpath(path.resolve(rootPath, relativePath));
    const relative = path.relative(rootPath, candidate);
    if (!relative || relative.split(path.sep)[0] === ".." || path.isAbsolute(relative)) return null;
    return candidate;
  } catch {
    return null;
  }
}

function mediaHeaders(contentType: string, size: number) {
  return {
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
    "Content-Length": String(size),
    "Content-Type": contentType,
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  };
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ assetId: string }> },
) {
  if (!requestIsLocal(request)) return unavailable();
  const { assetId } = await context.params;
  if (!/^[a-z0-9-]{1,100}$/.test(assetId)) return unavailable();

  let index: LocalMediaIndex;
  try {
    index = await readIndex();
  } catch {
    return unavailable();
  }

  const photo = index.photos.find((asset) =>
    asset.id === assetId || "product-photo-" + asset.productId === assetId);
  if (photo) {
    const fault = await localReadFault("photo");
    if (fault) return fault;
    const requestedWidth = Number(request.nextUrl.searchParams.get("width") ?? "640");
    if (![320, 640, 1280].includes(requestedWidth)) return unavailable();
    const variant = photo.variants.find((entry) => entry.width === requestedWidth);
    if (!variant) return unavailable();
    if (typeof variant.path !== "string" || !variant.path.endsWith(".webp")) return unavailable();
    const absolutePath = await safeResourcePath(mediaRoot, variant.path);
    if (!absolutePath) return unavailable();
    try {
      // Contest resources are outside the deployment and available only in development.
      const file = await stat(/* turbopackIgnore: true */ absolutePath);
      if (!file.isFile() || file.size < 12 || file.size > 5_000_000) return unavailable();
      const bytes = await readFile(/* turbopackIgnore: true */ absolutePath);
      if (bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") return unavailable();
      return new NextResponse(bytes, { headers: mediaHeaders("image/webp", bytes.byteLength) });
    } catch {
      return unavailable();
    }
  }

  const video = index.videos.find((asset) => asset.id === assetId);
  if (!video || video.source.mime !== "video/mp4" || typeof video.source.file !== "string" ||
      !/\.mp4$/i.test(video.source.file)) return unavailable();
  const absolutePath = await safeResourcePath(resourceRoot, video.source.file);
  if (!absolutePath) return unavailable();

  let fileSize: number;
  try {
    const file = await stat(/* turbopackIgnore: true */ absolutePath);
    fileSize = file.size;
    if (!file.isFile() || fileSize !== video.source.bytes || fileSize <= 0) return unavailable();
  } catch {
    return unavailable();
  }

  const range = request.headers.get("range");
  let start = 0;
  let end = fileSize - 1;
  let status = 200;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match || (!match[1] && !match[2])) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}`, "Cache-Control": "no-store" },
      });
    }
    if (!match[1]) {
      const suffixLength = Number(match[2]);
      if (suffixLength <= 0) return unavailable();
      start = Math.max(fileSize - suffixLength, 0);
    } else {
      start = Number(match[1]);
      if (match[2]) end = Math.min(Number(match[2]), fileSize - 1);
    }
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= fileSize || end < start) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}`, "Cache-Control": "no-store" },
      });
    }
    status = 206;
  }

  const headers = new Headers(mediaHeaders("video/mp4", end - start + 1));
  if (status === 206) headers.set("Content-Range", `bytes ${start}-${end}/${fileSize}`);
  const stream = createReadStream(/* turbopackIgnore: true */ absolutePath, { start, end });
  return new Response(Readable.toWeb(stream) as ReadableStream, { status, headers });
}
