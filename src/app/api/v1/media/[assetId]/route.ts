import { get } from "@vercel/blob";
import { connection } from "next/server";
import { mediaIdPattern } from "../../../../../lib/media/public-image";
import { createServerDatabaseClient } from "../../../../../server/db/client";
import { servePublicImage, unavailableImage } from "../../../../../server/media/public-image";

export async function GET(request: Request, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  if (process.env.ROSI_BLOB_PUBLIC_MEDIA !== "1" || !mediaIdPattern.test(assetId)) {
    return unavailableImage();
  }
  await connection();
  try {
    return await servePublicImage(await createServerDatabaseClient(), assetId, async (pathname) => {
      const result = await get(pathname, { access: "private", abortSignal: request.signal });
      return result?.statusCode === 200 ? { ...result.blob, stream: result.stream } : null;
    });
  } catch {
    return unavailableImage();
  }
}
