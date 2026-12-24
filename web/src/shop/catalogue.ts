// Store settings and departments. Small and always loaded: menus, page heads and the footer need them.
import file from "../generated/shop.json";
import type { Photo } from "../engine/types";

export interface CategoryInfo { id: string; name: string; count: number; photo: Photo | null }
/** A product in one colour. `side` is its longest side in mm, `rod` the size class of that side. */
export interface ShownProduct { item: number; slug: string; name: string; colour: string | null; price: number; side: number; rod: number; photo: Photo }
/** Products on one floor at one scale, in cm: a view box that is `w` wide and `h` high above the floor. */
export interface StandingRow { w: number; h: number; items: { src: string; x: number; y: number; w: number; h: number }[] }
export interface DepartmentInfo { id: string; name: string; short: string; line: string; count: number; rod: number; sign: ShownProduct; row: StandingRow; categories: CategoryInfo[] }
export interface DeliveryInfo { id: string; name: string; days: [number, number]; price: number; freeFrom: number | null; for: "parcel" | "large" }
/** A product in the line-up on the home page. All numbers are cm in one drawing; the floor is y = 0 and up is negative. */
export interface LineupItem extends ShownProduct { x: number; wide: number; high: number; image: { x: number; y: number; w: number; h: number }; crop: boolean; /** The longest side is the height. */ upright: boolean }
export interface Room extends ShownProduct { wide: number }
export interface ShopFile {
  store: {
    name: string; tagline: string; description: string; url: string; email: string; currency: string; returnsDays: number;
    /** From this number down a page says how many are left. */
    lowStock: number; maxPerLine: number;
    sizeClasses: { id: number; mm: number | null }[];
    /** Money in cents, lengths in mm, weights in g, as everywhere. */
    delivery: { large: { g: number; side: number; middle: number; side_g: number; thick: number }; options: DeliveryInfo[] };
    promos: { code: string; text: string }[];
  };
  makers: string[];
  products: number;
  /** Products in each size class, from the smallest. */
  sizes: number[];
  departments: DepartmentInfo[];
  lineup: LineupItem[];
  rooms: Room[];
}

const shopFile = file as unknown as ShopFile;
export const { store, departments, makers, products: productCount, sizes: sizeCounts, lineup, rooms } = shopFile;
export const department = (id: string) => departments.find((d) => d.id === id);
export const category = (id: string) => {
  for (const d of departments) {
    const c = d.categories.find((x) => x.id === id);
    if (c) return { department: d, category: c };
  }
  return undefined;
};
/** The size class of a length in mm, which is also the number of its rod. */
export const classOf = (mm: number) => store.sizeClasses.find((c) => c.mm === null || mm <= c.mm)!.id;
/** Address of a product, with its colour when that is not the first one. */
export const productPath = (p: { slug: string; colour: string | null }) => `/p/${p.slug}${p.colour ? `?colour=${p.colour}` : ""}`;
export const freeFrom = store.delivery.options.find((o) => o.id === "standard")!.freeFrom!;
