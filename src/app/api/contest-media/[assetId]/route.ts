import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

import { NextRequest, NextResponse } from "next/server";

import { isLocalContestMediaEnabled } from "@/lib/media/local-contest-media";

type LocalMediaIndex = {
  photos: Array<{
    id: string;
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
  const host = request.headers.get("host")?.split(":")[0]?.toLowerCase();
  return isLocalContestMediaEnabled() && host !== undefined && loopbackHosts.has(host);
}

async function readIndex() {
  const indexPath = path.join(mediaRoot, "contest-media-index.json");
  return JSON.parse(await readFile(indexPath, "utf8")) as LocalMediaIndex;
}

function safeResourcePath(relativePath: string) {
  const absolutePath = path.resolve(resourceRoot, relativePath);
  if (!absolutePath.startsWith(`${resourceRoot}${path.sep}`)) return null;
  return absolutePath;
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

  const photo = index.photos.find((asset) => asset.id === assetId);
  if (photo) {
    const requestedWidth = Number(request.nextUrl.searchParams.get("width") ?? "640");
    if (![320, 640, 1280].includes(requestedWidth)) return unavailable();
    const variant = photo.variants.find((entry) => entry.width === requestedWidth);
    if (!variant) return unavailable();
    const absolutePath = safeResourcePath(`media-optimized/${variant.path}`);
    if (!absolutePath) return unavailable();
    try {
      const bytes = await readFile(absolutePath);
      return new NextResponse(bytes, { headers: mediaHeaders("image/webp", bytes.byteLength) });
    } catch {
      return unavailable();
    }
  }

  const video = index.videos.find((asset) => asset.id === assetId);
  if (!video) return unavailable();
  const absolutePath = safeResourcePath(video.source.file);
  if (!absolutePath) return unavailable();

  let fileSize: number;
  try {
    fileSize = (await stat(absolutePath)).size;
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
    if (start >= fileSize || end < start) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}`, "Cache-Control": "no-store" },
      });
    }
    status = 206;
  }

  const headers = new Headers(mediaHeaders(video.source.mime || "video/mp4", end - start + 1));
  if (status === 206) headers.set("Content-Range", `bytes ${start}-${end}/${fileSize}`);
  const stream = createReadStream(absolutePath, { start, end });
  return new Response(Readable.toWeb(stream) as ReadableStream, { status, headers });
}
