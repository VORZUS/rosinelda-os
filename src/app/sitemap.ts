import type { MetadataRoute } from "next";
import { connection } from "next/server";

import { databaseCatalogRepository } from "@/server/catalog/repository";

function siteOrigin() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const origin = siteOrigin();
  let slugs: string[] = [];
  try {
    const catalog = await databaseCatalogRepository.getCatalogSnapshot();
    slugs = catalog.products.map((product) => product.slug);
  } catch {
    // The public index stays useful while local demo data is being prepared.
  }
  const paths = ["/", "/catalogo", ...slugs.map((slug) => `/catalogo/${encodeURIComponent(slug)}`)];
  return paths.map((path, index) => ({
    url: `${origin}${path}`,
    changeFrequency: index < 2 ? "weekly" : "monthly",
    priority: index === 0 ? 1 : index === 1 ? 0.8 : 0.6,
  }));
}
