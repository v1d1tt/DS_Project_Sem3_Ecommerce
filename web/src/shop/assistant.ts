// Tools for shopping assistants that work in the browser (WebMCP, document.modelContext). They ask
// the same engine as the pages, and the shopper sees each change and can undo it.
// No tool places an order. The shopper does that on the checkout page.
import type { Card, Shop } from "../engine/types";
import { departments, store } from "./catalogue";
import { rich } from "./format";
import { loadDetail } from "./product";
import { readQuery, SORTS } from "./query";
import { act, say } from "./say";
import { apply, engine } from "./store";

interface Tool<In> { name: string; title: string; description: string; inputSchema: object; annotations?: { readOnlyHint: boolean }; execute: (input: In) => Promise<object> }
interface ModelContext { registerTool: (tool: Tool<never>) => Promise<void> }

const dollars = (cents: number) => cents / 100;
const mm = (cm?: number) => (cm ? Math.round(cm * 10) : null);
const brief = (c: Card) => ({
  id: c.item, name: c.name, price: dollars(c.price), size_cm: { width: c.size.w / 10, depth: c.size.d / 10, height: c.size.h / 10 },
  colours: c.colours.map((x) => x.name), sold_out: c.stock === "out", rating: c.rating, page: `${store.url}/p/${c.slug}`,
});
const cart = ({ cart: c }: Shop) => ({
  lines: c.lines.map((l) => ({ sku: l.sku, name: l.name, colour: l.colour_name, size: l.size_name, quantity: l.qty, total: dollars(l.total) })),
  products: dollars(c.subtotal), delivery: dollars(c.delivery_price), total: dollars(c.total),
});

const search: Tool<{ text?: string; department?: string; max_price?: number; space?: { width?: number; depth?: number; height?: number }; sort?: string }> = {
  name: "search_products", title: "Search products",
  description: "Finds products of this demo store by words, department, price and the space they must fit in. Words can hold limits, such as 'black lamp under $60'.",
  inputSchema: {
    type: "object",
    properties: {
      text: { type: "string", description: "What to look for" },
      department: { type: "string", enum: departments.map((d) => d.id) },
      max_price: { type: "number", description: "Highest price in US dollars" },
      space: { type: "object", description: "Free space in cm. Leave out a side that does not matter.", properties: { width: { type: "number" }, depth: { type: "number" }, height: { type: "number" } } },
      sort: { type: "string", enum: SORTS.map((s) => s.id) },
    },
  },
  annotations: { readOnlyHint: true },
  async execute({ text = "", department, max_price, space, sort = "best" }) {
    const query = readQuery({ q: text, in: department ?? null, sort });
    if (max_price) query.filters.price = { from: null, to: Math.round(max_price * 100) };
    if (space) query.filters.fits = { w: mm(space.width), d: mm(space.depth), h: mm(space.height) };
    const list = await (await engine()).browse(query);
    return { total: list.total, products: list.cards.slice(0, 8).map(brief) };
  },
};

const read: Tool<{ id: number }> = {
  name: "read_product", title: "Read a product",
  description: "Gives the description, materials, reviews and every colour and size of one product, with price, stock and the sku for the cart.",
  inputSchema: { type: "object", properties: { id: { type: "integer", description: "The id from search_products" } }, required: ["id"] },
  annotations: { readOnlyHint: true },
  async execute({ id }) {
    const e = await engine();
    const [card] = await e.cards([id]);
    if (!card) return { error: "There is no product with this id." };
    const [detail, choices] = await Promise.all([loadDetail(card.slug), e.choices(id)]);
    return {
      ...brief(card), description: rich(detail.description, "cm"), materials: detail.materials,
      choices: choices.map((c) => ({ sku: c.sku, colour: c.colour, size: c.size, price: dollars(c.price), in_stock: c.left })),
      reviews: detail.reviews.slice(0, 3).map((r) => ({ stars: r.stars, size_was: r.fit, text: r.text })),
    };
  },
};

const add: Tool<{ sku: string; quantity?: number }> = {
  name: "add_to_cart", title: "Add to cart",
  description: "Puts one colour and size of a product in the cart of the shopper. It does not order anything.",
  inputSchema: { type: "object", properties: { sku: { type: "string", description: "The sku from read_product" }, quantity: { type: "integer", minimum: 1, maximum: 20 } }, required: ["sku"] },
  async execute({ sku, quantity = 1 }) {
    try {
      const shop = await apply({ type: "add", sku, qty: quantity });
      const line = shop.cart.lines.find((l) => l.sku === sku);
      say(`Your assistant put ${line?.name ?? "a product"} in your cart.`, { name: "Undo", run: () => void act({ type: "undo" }) });
      return cart(shop);
    } catch (error) { return { error: (error as Error).message }; }
  },
};

const look: Tool<object> = {
  name: "read_cart", title: "Read the cart",
  description: "Gives the products in the cart, the delivery price and the total, in US dollars.",
  inputSchema: { type: "object", properties: {} },
  annotations: { readOnlyHint: true },
  execute: async () => cart(await (await engine()).shop()),
};

export async function offerTools() {
  const { modelContext } = document as unknown as { modelContext: ModelContext };
  for (const tool of [search, read, add, look] as Tool<never>[]) await modelContext.registerTool(tool);
}
