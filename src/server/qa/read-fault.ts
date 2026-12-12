import "server-only";
import { readFile } from "node:fs/promises";
import { errorResponse } from "../auth/http";

/** Optional read fault for the authorized loopback fixture only. */
export async function localReadFault(resource: "dashboard" | "pos" | "photo") {
  if (process.env.NODE_ENV !== "development" || !process.env.ROSI_LOCAL_DATABASE_PATH ||
      process.env.ROSI_QA_READ_FAULT !== "1") return null;
  const origin = process.env.APP_ORIGIN;
  if (!origin || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)) return null;
  const marker = process.env.ROSI_LOCAL_DATABASE_PATH + ".read-fault";
  const scenario = await readFile(/* turbopackIgnore: true */ marker, "utf8").catch(() => "");
  if (scenario.trim() !== resource) return null;
  if (resource === "photo") return errorResponse(404, "QA_IMAGE_MISSING", "Fotografía temporalmente no disponible.");
  await new Promise((resolve) => setTimeout(resolve, 1500));
  return errorResponse(503, "QA_READ_UNAVAILABLE", "Lectura temporalmente no disponible.");
}
