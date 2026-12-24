// The full record of one product (web/public/data/p/<slug>.json) and what its page tells search engines.
import type { Photo, Size } from "../engine/types";
import type { Head } from "./page";
import type { ProductPage } from "../router";
import { category, department, store } from "./catalogue";
import { rich } from "./format";

export type Side = "w" | "d" | "h";
export interface DetailSize extends Size { id: string; name: string; price: number }
export interface DetailReview { stars: number; fit: "smaller" | "expected" | "larger"; title: string; text: string; name: string; date: string }
export interface ProductDetail {
  item: number; slug: string; summary: string; description: string; highlights: string[]; size: Size; /** False for things that hang on a wall. */ turns: boolean; size_from: string | null;
  measures: { name: string; mm: number }[]; materials: string[]; specs: { name: string; value: string }[]; care: string | null;
  scale: "eu-women" | "eu-men" | "eu-kids" | null; sizes: DetailSize[];
  colours: { id: string; /** The size to open with: the first one in stock. */ first_size: string | null; /** The sides that the main photo shows at their true length. */ sides: { across: Side | null; up: Side | null }; photos: Photo[]; model: string | null }[];
  /** How many people gave 1, 2, 3, 4 and 5 stars. */
  ratings: number[];
  reviews: DetailReview[];
}

export const sku = (item: number, colour: string, size?: string | null) => [item, colour, size].filter(Boolean).join("-");

export async function loadDetail(slug: string): Promise<ProductDetail> {
  const reply = await fetch(`/data/p/${slug}.json`);
  if (!reply.ok) throw new Error("The details did not load. Check your connection and try again.");
  return (await reply.json()) as ProductDetail;
}

const cm = (mm: number) => ({ "@type": "QuantitativeValue", value: mm / 10, unitCode: "CMT" });

export function productHead({ card, detail }: ProductPage): Head {
  const url = `${store.url}/p/${card.slug}`;
  const c = category(card.category)!;
  return {
    title: `${card.name} | ${store.name}`,
    description: `${rich(detail.summary, "cm")} A product of the demo store ${store.name}.`,
    image: `${store.url}/share/${card.slug}.jpg`,
    ld: [
      {
        // No offer in here: this is a demo store, and a price in a search result would look real.
        "@context": "https://schema.org", "@type": "Product", name: card.name, sku: String(card.item), url, image: [`${store.url}${card.colours[0]!.photo.src}.avif`], description: rich(detail.description, "cm"),
        brand: { "@type": "Brand", name: card.maker }, category: c.category.name, material: detail.materials.join(", "),
        width: cm(detail.size.w), depth: cm(detail.size.d), height: cm(detail.size.h),
        ...(detail.size.g ? { weight: { "@type": "QuantitativeValue", value: detail.size.g / 1000, unitCode: "KGM" } } : {}),
      },
      {
        "@context": "https://schema.org", "@type": "BreadcrumbList",
        itemListElement: [{ name: department(card.department)!.name, item: `${store.url}/d/${card.department}` }, { name: c.category.name, item: `${store.url}/d/${card.department}/${card.category}` }, { name: card.name, item: url }].map((x, i) => ({ "@type": "ListItem", position: i + 1, ...x })),
      },
    ],
  };
}
