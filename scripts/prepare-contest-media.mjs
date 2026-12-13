import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const projectRoot = path.resolve(appRoot, "..");
const resourcesRoot = path.join(projectRoot, "recursos");
const manifestPath = path.join(projectRoot, "documentacion", "media-manifest.json");
const outputRoot = path.join(resourcesRoot, "media-optimized");
const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));

async function walk(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const absolutePath = path.join(directory, entry.name);
    if (entry.name.startsWith("._") || entry.name.startsWith(".")) return [];
    return entry.isDirectory() ? walk(absolutePath) : [absolutePath];
  }));
  return nested.flat();
}

const allFiles = await walk(resourcesRoot);
const byFilename = new Map();
for (const absolutePath of allFiles) {
  const key = path.basename(absolutePath).toLocaleLowerCase("en-US");
  byFilename.set(key, [...(byFilename.get(key) ?? []), absolutePath]);
}

async function findSource(original) {
  const candidates = byFilename.get(original.nombre_archivo.toLocaleLowerCase("en-US")) ?? [];
  for (const candidate of candidates) {
    const digest = createHash("sha256").update(await fs.readFile(candidate)).digest("hex");
    if (digest === original.sha256) return candidate;
  }
  throw new Error(`No se encontró una fuente local que coincida con el SHA-256 esperado (${original.fuente_id ?? "sin fuente"}).`);
}

function outputPath(relativePath) {
  const resolved = path.resolve(outputRoot, relativePath);
  if (!resolved.startsWith(`${outputRoot}${path.sep}`)) {
    throw new Error("El manifiesto intenta escribir fuera de media-optimized.");
  }
  return resolved;
}

function sourceRelativePath(absolutePath) {
  return path.relative(resourcesRoot, absolutePath).split(path.sep).join("/");
}

const mediaIndex = {
  version: 1,
  scope: "contest-local-preview",
  generatedAt: new Date().toISOString(),
  sourceManifest: "../documentacion/media-manifest.json",
  transformation: {
    photos: "Sharp WebP, sRGB, metadata removed, original aspect ratio, no crop or enlargement",
    videos: "Original sources range-streamed on demand in localhost development only; no video copies or transcodes",
    sharp: sharp.versions.sharp,
  },
  photos: [],
  videos: [],
  skippedEditorialVideos: [],
};
const generatedProducts = {};
const seenPhotoIds = new Set();
const seenVideoIds = new Set();

for (const product of manifest.productos ?? []) {
  const photos = [];
  for (const photo of product.fotos ?? []) {
    if (seenPhotoIds.has(photo.id)) continue;
    seenPhotoIds.add(photo.id);
    const sourcePath = await findSource(photo.original);
    const variants = [];
    for (const variant of photo.derivados ?? []) {
      const target = outputPath(variant.ruta);
      await fs.mkdir(path.dirname(target), { recursive: true });
      const result = await sharp(sourcePath)
        .rotate()
        .resize({ width: variant.ancho, height: variant.alto, fit: "inside", withoutEnlargement: true })
        .toColourspace("srgb")
        .webp({ quality: variant.calidad_codificador ?? 83, effort: 5, smartSubsample: true })
        .toFile(target);
      variants.push({
        path: path.relative(outputRoot, target).split(path.sep).join("/"),
        width: result.width,
        height: result.height,
        bytes: result.size,
        sha256: createHash("sha256").update(await fs.readFile(target)).digest("hex"),
      });
    }
    const indexedPhoto = {
      id: photo.id,
      productId: product.id,
      alt: photo.alt,
      source: {
        file: sourceRelativePath(sourcePath),
        sourceId: photo.original.fuente_id,
        sha256: photo.original.sha256,
        bytes: photo.original.bytes,
      },
      variants,
    };
    mediaIndex.photos.push(indexedPhoto);
    photos.push(indexedPhoto);
  }

  const video = product.video;
  if (video?.id && !seenVideoIds.has(video.id)) {
    const sourcePath = await findSource(video.original);
    seenVideoIds.add(video.id);
    const indexedVideo = {
      id: video.id,
      productId: product.id,
      description: video.descripcion_visual,
      source: {
        file: sourceRelativePath(sourcePath),
        sourceId: video.original.fuente_id,
        sha256: video.original.sha256,
        bytes: video.original.bytes,
        mime: video.original.mime_type ?? "video/mp4",
        audioPresent: video.original.audio_fuente ?? null,
      },
      playback: "explicit-user-action",
      localOnly: true,
      transcoded: false,
    };
    mediaIndex.videos.push(indexedVideo);
  }

  const primaryPhoto = photos.find((photo) => photo.id === product.foto_principal_id);
  generatedProducts[product.id] = {
    photoId: primaryPhoto?.id ?? null,
    photoAlt: primaryPhoto?.alt ?? null,
    photoWidth: primaryPhoto?.variants.find((variant) => variant.width === 1280)?.width ?? null,
    photoHeight: primaryPhoto?.variants.find((variant) => variant.width === 1280)?.height ?? null,
    videoId: video?.id ?? null,
    videoDescription: video?.descripcion_visual ?? null,
    videoPosterPhotoId: primaryPhoto?.id ?? null,
  };
}

for (const video of manifest.videos_editoriales ?? []) {
  if (!video.derivados?.length) {
    mediaIndex.skippedEditorialVideos.push({ id: video.id, reason: "No hay derivado de video registrado." });
    continue;
  }
  const sourcePath = await findSource(video.original);
  mediaIndex.videos.push({
    id: video.id,
    productId: null,
    description: video.descripcion_visual,
    source: {
      file: sourceRelativePath(sourcePath),
      sourceId: video.original.fuente_id,
      sha256: video.original.sha256,
      bytes: video.original.bytes,
      mime: video.original.mime_type ?? "video/mp4",
      audioPresent: video.original.audio_fuente ?? null,
    },
    playback: "explicit-user-action",
    localOnly: true,
    transcoded: false,
  });
}

await fs.mkdir(outputRoot, { recursive: true });
await fs.writeFile(path.join(outputRoot, "contest-media-index.json"), `${JSON.stringify(mediaIndex, null, 2)}\n`, "utf8");
await fs.mkdir(path.join(appRoot, "src", "lib", "media"), { recursive: true });
await fs.writeFile(
  path.join(appRoot, "src", "lib", "media", "contest-assets.generated.ts"),
  `// Generated from the private media manifest. Do not add Drive URLs or original hashes here.\nexport type ContestProductMedia = { photoId: string | null; photoAlt: string | null; photoWidth: number | null; photoHeight: number | null; videoId: string | null; videoDescription: string | null; videoPosterPhotoId: string | null };\nexport const contestAssetsByProductId: Record<string, ContestProductMedia> = ${JSON.stringify(generatedProducts, null, 2)};\n\nexport const contestCoverPhotoId = ${JSON.stringify(generatedProducts["copa-rosinelda"]?.photoId ?? null)} as const;\n`,
  "utf8",
);

const totalPhotoBytes = mediaIndex.photos.flatMap((photo) => photo.variants).reduce((total, variant) => total + variant.bytes, 0);
console.log(JSON.stringify({
  photos: mediaIndex.photos.length,
  photoVariants: mediaIndex.photos.reduce((total, photo) => total + photo.variants.length, 0),
  photoVariantBytes: totalPhotoBytes,
  videosAvailableOnDemand: mediaIndex.videos.length,
  videoFilesCopied: 0,
  skippedEditorialVideos: mediaIndex.skippedEditorialVideos.length,
  output: "../recursos/media-optimized (outside Git)",
}, null, 2));
