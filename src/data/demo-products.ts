import type { PublicCatalogItem } from "@/lib/contracts/public";

export interface DemoProduct extends PublicCatalogItem {
  source: "demo";
}

export const demoProducts: readonly DemoProduct[] = [
  {
    id: "copa-rosinelda",
    source: "demo",
    slug: "copa-rosinelda",
    name: "Copa Rosinelda",
    category: "Copas",
    imageUrl: null,
  },
  {
    id: "copa-tropical",
    source: "demo",
    slug: "copa-tropical",
    name: "Copa Tropical",
    category: "Copas",
    imageUrl: null,
  },
  {
    id: "copa-amor",
    source: "demo",
    slug: "copa-amor",
    name: "Copa Amor",
    category: "Copas",
    imageUrl: null,
  },
  {
    id: "banana-split",
    source: "demo",
    slug: "banana-split",
    name: "Banana Split",
    category: "Postres",
    imageUrl: null,
  },
  {
    id: "fresas-con-crema",
    source: "demo",
    slug: "fresas-con-crema",
    name: "Fresas con crema",
    category: "Postres",
    imageUrl: null,
  },
  {
    id: "frozen-de-sabores",
    source: "demo",
    slug: "frozen-de-sabores",
    name: "Frozen de sabores",
    category: "Bebidas",
    imageUrl: null,
  },
  {
    id: "granizado-natural",
    source: "demo",
    slug: "granizado-natural",
    name: "Granizado natural",
    category: "Bebidas",
    imageUrl: null,
  },
  {
    id: "affogato",
    source: "demo",
    slug: "affogato",
    name: "Affogato",
    category: "Bebidas",
    imageUrl: null,
  },
];
