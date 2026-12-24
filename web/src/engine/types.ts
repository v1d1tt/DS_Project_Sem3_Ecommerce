// Made from engine/src/types.rs by `cargo run -p engine --example types --features types`.
// Do not edit by hand.

export type Stock = "in" | "low" | "out";
export type Photo = { 
/**
 * Path without size and file type.
 */
src: string, 
/**
 * Width in pixels.
 */
w: number, 
/**
 * Height in pixels.
 */
h: number, 
/**
 * Where the product stands in the picture.
 */
box: [number, number, number, number] | null, 
/**
 * Main colour of the picture.
 */
tone: string | null, 
/**
 * "main", "scene" and so on.
 */
kind: string, 
/**
 * What a scene shows.
 */
note: string, 
/**
 * Width of the whole picture in mm when the product in it has its true size.
 */
mm: number | null, };
export type Size = { 
/**
 * Width.
 */
w: number, 
/**
 * Depth.
 */
d: number, 
/**
 * Height.
 */
h: number, 
/**
 * Weight, when it is known.
 */
g: number | null, };
export type CardColour = { id: string, name: string, family: string, swatch: string, photo: Photo, scene: Photo | null, stock: Stock, };
export type Card = { item: number, slug: string, name: string, maker: string, department: string, category: string, 
/**
 * Price of the cheapest size.
 */
price: number, 
/**
 * The price before the offer.
 */
was: number | null, 
/**
 * True when sizes have different prices.
 */
price_from: boolean, size: Size, 
/**
 * 1 to 10, from the longest side.
 */
size_class: number, colours: Array<CardColour>, 
/**
 * Index of the colour to show first.
 */
colour: number, 
/**
 * How many sizes to choose from, 0 when there is one size only.
 */
sizes: number, 
/**
 * Average with one decimal, 0 without reviews.
 */
rating: number, reviews: number, stock: Stock, is_new: boolean, has_3d: boolean, };
export type Range = { from: number | null, to: number | null, };
export type Space = { w: number | null, d: number | null, h: number | null, };
export type Filters = { category: Array<string>, maker: Array<string>, 
/**
 * Colour families, or a colour word such as "navy".
 */
colour: Array<string>, material: Array<string>, size_class: Array<number>, price: Range | null, width: Range | null, depth: Range | null, height: Range | null, fits: Space | null, 
/**
 * At least this rating.
 */
rating: number | null, sale: boolean, in_stock: boolean, is_new: boolean, 
/**
 * Attribute id to values as text. "400..500" is a range in the unit of
 * the facet; one end may be missing.
 */
attributes: Record<string, string[]>, };
export type Sort = "best" | "popular" | "price-up" | "price-down" | "rating" | "newest" | "small-first" | "large-first";
export type Query = { text: string, department: string | null, filters: Filters, sort: Sort, 
/**
 * From 1.
 */
page: number, per_page: number, };
export type FacetValue = { id: string, name: string, count: number, on: boolean, swatch: string | null, };
export type FacetRange = { min: number, max: number, from: number | null, to: number | null, 
/**
 * Products in each of 16 equal steps from min to max.
 */
bars: Array<number>, };
export type Facet = { id: string, name: string, kind: "list" | "colour" | "size" | "range" | "flag", unit: "" | "cents" | "mm" | "g" | "ml", values: Array<FacetValue>, range: FacetRange | null, };
export type Reading = { kind: "price" | "width" | "depth" | "height" | "length" | "colour" | "for" | "sale" | "sort", 
/**
 * Lowest price or length.
 */
label_from: number | null, 
/**
 * Highest price or length.
 */
label_to: number | null, 
/**
 * The colour, the attribute value or the sort.
 */
value: string | null, 
/**
 * The exact words.
 */
phrase: string, 
/**
 * The text without these words.
 */
without: string, };
export type Rescue = { drop: string, label: string, total: number, query: Query, };
export type Listing = { total: number, page: number, pages: number, cards: Array<Card>, facets: Array<Facet>, readings: Array<Reading>, corrected: Array<{ from: string, to: string, }>, 
/**
 * True: no product has all the words, these have most of them.
 */
partial: boolean, rescue: Array<Rescue>, near: Array<Card>, };
export type Suggestions = { corrected: Array<{ from: string, to: string, }>, searches: Array<string>, categories: Array<{ department: string, category: string, name: string, count: number, }>, cards: Array<Card>, total: number, };
export type Related = { together: Array<Card>, similar: Array<Card>, };
export type Choice = { sku: string, 
/**
 * Id of the colour.
 */
colour: string, 
/**
 * Id of the size, none when there is one size only.
 */
size: string | null, price: number, was: number | null, 
/**
 * Units left.
 */
left: number, };
export type Line = { sku: string, item: number, slug: string, name: string, maker: string, department: string, category: string, colour: string, colour_name: string, swatch: string, size_name: string | null, photo: Photo, size: Size, size_class: number, price: number, was: number | null, qty: number, 
/**
 * The most that can be in the cart.
 */
max: number, total: number, 
/**
 * Units left in the store.
 */
stock: number, large: boolean, };
export type DeliveryChoice = { id: string, name: string, 
/**
 * Working days, first and last.
 */
days: [number, number], price: number, free: boolean, on: boolean, };
export type Cart = { lines: Array<Line>, later: Array<Line>, count: number, 
/**
 * With the old prices of offers.
 */
list_total: number, 
/**
 * With today's prices.
 */
subtotal: number, promo: { code: string, text: string, amount: number, } | null, promo_problem: string | null, delivery: Array<DeliveryChoice>, delivery_price: number, 
/**
 * Cents missing for free delivery.
 */
to_free: number | null, total: number, g: number, large: boolean, undo: string | null, redo: string | null, notices: Array<string>, };
export type Step = "placed" | "packed" | "sent" | "arriving" | "delivered" | "cancelled" | "return-asked" | "returned";
export type Address = { name: string, line1: string, line2: string, city: string, region: string, postcode: string, country: string, };
export type Order = { number: string, at: number, step: Step, steps: Array<{ step: Step, at: number, }>, next: Array<Step>, lines: Array<Line>, list_total: number, subtotal: number, promo: { code: string, text: string, amount: number, } | null, delivery: DeliveryChoice, delivery_price: number, total: number, 
/**
 * First and last delivery day.
 */
promise: [number, number], email: string, address: Address, note: string, can_cancel: boolean, can_return: boolean, return_until: number | null, 
/**
 * True for the made-up orders of the desk.
 */
sample: boolean, };
export type Review = { item: number, stars: number, fit: "smaller" | "expected" | "larger", title: string, text: string, name: string, at: number, };
export type Shop = { cart: Cart, saved: Array<Card>, recent: Array<Card>, compare: Array<Card>, orders: Array<Order>, reviews: Array<Review>, notices: Array<string>, };
export type Event = { "type": "add", sku: string, qty: number, } | { "type": "qty", sku: string, qty: number, } | { "type": "remove", sku: string, } | { "type": "later", sku: string, } | { "type": "to-cart", sku: string, } | { "type": "remove-later", sku: string, } | { "type": "empty" } | { "type": "undo" } | { "type": "redo" } | { "type": "promo", code: string, } | { "type": "no-promo" } | { "type": "delivery", id: string, } | { "type": "place", at: number, email: string, address: Address, note: string, } | { "type": "step", number: string, to: Step, at: number, } | { "type": "reorder", number: string, } | { "type": "save", item: number, on: boolean, } | { "type": "compare", item: number, on: boolean, } | { "type": "no-compare" } | { "type": "view", item: number, } | { "type": "forget-views" } | { "type": "review", item: number, stars: number, fit: string, title: string, text: string, name: string, at: number, } | { "type": "remove-review", item: number, } | { "type": "stock", sku: string, count: number, } | { "type": "price", item: number, price: number, was: number | null, };
export type Desk = { 
/**
 * To pack and to send, the most urgent first.
 */
queue: Array<Order>, 
/**
 * On the way to the customer or back to the store, the latest change first.
 */
moving: Array<Order>, counts: { to_pack: number, to_send: number, on_the_way: number, returns: number, 
/**
 * Colours and sizes with nothing left.
 */
sold_out: number, 
/**
 * Colours and sizes that will be sold out in two weeks.
 */
soon: number, }, low: Array<{ sku: string, item: number, slug: string, name: string, 
/**
 * Colour and size.
 */
variant: string, photo: Photo, stock: number, sold_30: number, 
/**
 * How long the stock lasts at this speed.
 */
days_left: number | null, }>, days: Array<{ ago: number, orders: number, units: number, revenue: number, }>, departments: Array<{ id: string, name: string, units: number, revenue: number, }>, top: Array<{ card: Card, units: number, revenue: number, }>, };
