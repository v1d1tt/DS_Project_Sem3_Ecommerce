// The shape of the hand-edited files in catalog/. The schema in
// catalog/schema/product.schema.json checks the same shape and helps the editor.

export interface ProductPhoto {
  file: string;
  kind: "main" | "angle" | "detail" | "scene";
  note?: string;
  source?: string;
  /** How scripts/photos/cutout.py cuts a main photo. Most photos need no value. */
  cut?: "object" | "solid" | "whole" | "glass" | "outline" | "fine" | "object-floor" | "whole-floor" | "fine-floor";
}

export interface ProductColour {
  name: string;
  family: string;
  swatch: string;
  /** One number, or one number for each size. */
  stock: number | number[];
  source?: string;
  model?: string;
  photos: ProductPhoto[];
}

export interface ProductSize {
  name: string;
  w?: number;
  d?: number;
  h?: number;
  kg?: number;
  price: number;
}

export interface ProductReview {
  stars: number;
  fit: "smaller" | "expected" | "larger";
  title: string;
  text: string;
  name: string;
  date: string;
}

export interface Product {
  item: number;
  name: string;
  maker: string;
  category: string;
  price: number;
  was?: number;
  added: string;
  summary: string;
  description: string;
  highlights: string[];
  size: { w: number; d: number; h: number; kg?: number };
  /** Width in cm of what the main photos show, when that is not one product: a set, a folded blanket, a part of a chain. */
  photoWidth?: number;
  sizeFrom?: string;
  measures?: Record<string, number>;
  materials: string[];
  attributes?: Record<string, string | number>;
  specs?: Record<string, string>;
  care?: string;
  keywords: string[];
  scale?: "eu-women" | "eu-men" | "eu-kids";
  sizes?: ProductSize[];
  colours: ProductColour[];
  reviews: ProductReview[];
}

/** A product with the facts that come from its place on disk. */
export interface PlacedProduct extends Product {
  slug: string;
  department: string;
  path: string;
}

export type AttributeKind = "number" | "cm" | "kg" | "litre" | "choice";

export interface Category {
  id: string;
  name: string;
  /** Hangs on a wall, so it has one right way round. Everything else may stand sideways in a space. */
  hangs?: true;
  attributes: Record<string, string[] | null>;
}

export interface Department {
  id: string;
  name: string;
  short: string;
  line: string;
  /** The product that stands for the department. Its size gives the department its rod. */
  sign: { item: number; colour: string };
  /** Products that stand in the department's rod on the home page, all at one scale. */
  row: StandingEntry[];
  categories: Category[];
}

/** A room photo on the home page. `rod` is its width in tenths of the page, which also gives its colour. */
export interface RoomEntry { item: number; scene: string; rod: number }

/** A product that stands next to others at one scale. */
export interface StandingEntry {
  item: number;
  colour: string;
  /** Hangs from the ceiling. */
  hang?: boolean;
  /** Part of the photo to use, as fractions: left, top, right, bottom. */
  crop?: [number, number, number, number];
  /** Space to the product on the left in cm. Negative: this one stands in front. */
  gap?: number;
}

export interface Departments {
  attributes: Record<string, { name: string; kind: AttributeKind }>;
  departments: Department[];
}

export interface DeliveryOption {
  id: string;
  name: string;
  days: [number, number];
  price: number;
  freeFrom: number | null;
  for: "parcel" | "large";
}

export interface Promo {
  code: string;
  text: string;
  kind: "percent" | "amount" | "delivery";
  value: number;
  from: number;
  firstOrder?: boolean;
}

export interface StoreFile {
  name: string;
  tagline: string;
  description: string;
  url: string;
  email: string;
  currency: string;
  ownLabel: string;
  sizeClasses: { id: number; upTo: number | null; name: string }[];
  delivery: {
    /** Needs two people: over `kg`; or over `side` and `middle`, and `sideKg` or more. Without a weight, over `thick` counts in place of `sideKg`. Sides in cm. */
    large: { kg: number; side: number; middle: number; sideKg: number; thick: number };
    options: DeliveryOption[];
  };
  returns: { days: number };
  promos: Promo[];
  lowStock: number;
  maxPerLine: number;
}

/** What the photo script measured. Keys are "<item>/<file>". */
export type PhotoFacts = Record<string, { w: number; h: number; box?: [number, number, number, number]; tone?: string; cut?: ProductPhoto["cut"]; retouch?: string }>;

/** The 3D models that the shop wants, by "<item>-<colour id>". scripts/models/build.ts adds the facts. */
export type ModelFacts = Record<string, { bytes?: number; mm?: { w: number; d: number; h: number }; triangles?: number }>;

/** Shoe sizes by scale. Kept here because three scripts need them. */
export const SHOE_SIZES: Record<NonNullable<Product["scale"]>, string[]> = {
  "eu-women": ["36", "37", "38", "39", "40", "41"],
  "eu-men": ["40", "41", "42", "43", "44", "45", "46"],
  "eu-kids": ["28", "29", "30", "31", "32", "33", "34"],
};

export const slugify = (text: string) =>
  text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The name of a 3D model: its key in catalog/models.json and its file in web/public/models/. */
export const modelKey = (item: number, colour: string) => `${item}-${slugify(colour)}`;
