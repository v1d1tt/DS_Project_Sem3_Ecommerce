//! Everything that crosses the bridge between the engine and the page.
//!
//! The TypeScript types are made from this file (`examples/types.rs`), so the
//! two sides cannot drift apart. Money is whole cents, lengths are whole mm,
//! weight is grams, times are milliseconds since 1970.

use crate::event::FlatEvent;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// A type that the page also knows.
macro_rules! shared {
    ($($(#[$meta:meta])* pub $kind:ident $name:ident $body:tt)*) => {
        $(
            #[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
            #[cfg_attr(feature = "types", derive(ts_rs::TS))]
            $(#[$meta])*
            pub $kind $name $body
        )*

        /// The TypeScript text of all types in this file.
        #[cfg(feature = "types")]
        pub fn typescript() -> String {
            use ts_rs::TS;
            let config = ts_rs::Config::new().with_large_int("number");
            let mut out = String::new();
            $(
                if !INLINED.contains(&stringify!($name)) {
                    out.push_str("export ");
                    out.push_str(&$name::decl(&config));
                    out.push('\n');
                }
            )*
            out
        }
    };
}

/// Small shapes that have no name on the page: they are written where they are used.
#[cfg(feature = "types")]
const INLINED: [&str; 13] = [
    "Correction",
    "FoundCategory",
    "Promo",
    "StepTime",
    "DeskCounts",
    "LowStock",
    "DeskDay",
    "DeskDepartment",
    "TopProduct",
    "Fit",
    "FacetKind",
    "Unit",
    "ReadingKind",
];

shared! {
    /// How much is left, in words.
    #[derive(Copy, Eq)]
    #[serde(rename_all = "lowercase")]
    pub enum Stock { In, Low, Out }

    /// One picture.
    pub struct Photo {
        /// Path without size and file type.
        pub src: String,
        /// Width in pixels.
        pub w: u32,
        /// Height in pixels.
        pub h: u32,
        /// Where the product stands in the picture.
        #[serde(default)]
        pub r#box: Option<[f64; 4]>,
        /// Main colour of the picture.
        #[serde(default)]
        pub tone: Option<String>,
        /// "main", "scene" and so on.
        #[serde(default)]
        pub kind: String,
        /// What a scene shows.
        #[serde(default)]
        pub note: String,
        /// Width of the whole picture in mm when the product in it has its true size.
        #[serde(default)]
        pub mm: Option<u32>,
    }

    /// Outer size and weight.
    #[derive(Copy, Eq)]
    pub struct Size {
        /// Width.
        pub w: u32,
        /// Depth.
        pub d: u32,
        /// Height.
        pub h: u32,
        /// Weight, when it is known.
        #[serde(default)]
        pub g: Option<u32>,
    }

    /// One colour of a product.
    pub struct CardColour {
        pub id: String,
        pub name: String,
        pub family: String,
        pub swatch: String,
        pub photo: Photo,
        pub scene: Option<Photo>,
        pub stock: Stock,
    }

    /// A product as a list shows it.
    pub struct Card {
        pub item: u32,
        pub slug: String,
        pub name: String,
        pub maker: String,
        pub department: String,
        pub category: String,
        /// Price of the cheapest size.
        pub price: u32,
        /// The price before the offer.
        pub was: Option<u32>,
        /// True when sizes have different prices.
        pub price_from: bool,
        pub size: Size,
        /// 1 to 10, from the longest side.
        pub size_class: u32,
        pub colours: Vec<CardColour>,
        /// Index of the colour to show first.
        pub colour: u32,
        /// How many sizes to choose from, 0 when there is one size only.
        pub sizes: u32,
        /// Average with one decimal, 0 without reviews.
        pub rating: f64,
        pub reviews: u32,
        pub stock: Stock,
        pub is_new: bool,
        pub has_3d: bool,
    }

    /// From and to, both included. A missing end does not limit.
    #[derive(Copy, Default)]
    #[serde(default)]
    pub struct Range { pub from: Option<f64>, pub to: Option<f64> }

    /// A space that a product must fit in. A missing side does not limit.
    #[derive(Copy, Default)]
    #[serde(default)]
    pub struct Space { pub w: Option<f64>, pub d: Option<f64>, pub h: Option<f64> }

    /// All filters. Values in one list are OR, the filters together are AND.
    #[derive(Default)]
    #[serde(default)]
    pub struct Filters {
        pub category: Vec<String>,
        pub maker: Vec<String>,
        /// Colour families, or a colour word such as "navy".
        pub colour: Vec<String>,
        pub material: Vec<String>,
        pub size_class: Vec<u32>,
        pub price: Option<Range>,
        pub width: Option<Range>,
        pub depth: Option<Range>,
        pub height: Option<Range>,
        pub fits: Option<Space>,
        /// At least this rating.
        pub rating: Option<f64>,
        pub sale: bool,
        pub in_stock: bool,
        pub is_new: bool,
        /// Attribute id to values as text. "400..500" is a range in the unit of
        /// the facet; one end may be missing.
        #[cfg_attr(feature = "types", ts(type = "Record<string, string[]>"))]
        pub attributes: BTreeMap<String, Vec<String>>,
    }

    /// The order of a list.
    #[derive(Copy, Eq, Default)]
    #[serde(rename_all = "kebab-case")]
    pub enum Sort {
        #[default]
        Best,
        Popular,
        PriceUp,
        PriceDown,
        Rating,
        Newest,
        SmallFirst,
        LargeFirst,
    }

    /// One question to the store.
    #[serde(default)]
    pub struct Query {
        pub text: String,
        pub department: Option<String>,
        pub filters: Filters,
        pub sort: Sort,
        /// From 1.
        pub page: u32,
        pub per_page: u32,
    }

    /// One value of a facet.
    pub struct FacetValue {
        pub id: String,
        pub name: String,
        pub count: u32,
        pub on: bool,
        pub swatch: Option<String>,
    }

    /// A facet with a slider.
    pub struct FacetRange {
        pub min: u32,
        pub max: u32,
        pub from: Option<u32>,
        pub to: Option<u32>,
        /// Products in each of 16 equal steps from min to max.
        pub bars: Vec<u32>,
    }

    /// How the page draws a facet.
    #[derive(Copy, Eq)]
    #[serde(rename_all = "lowercase")]
    pub enum FacetKind { List, Colour, Size, Range, Flag }

    /// What the numbers of a facet mean.
    #[derive(Copy, Eq)]
    #[serde(rename_all = "lowercase")]
    pub enum Unit {
        #[serde(rename = "")]
        None,
        Cents,
        Mm,
        G,
        Ml,
    }

    /// One filter with its values and counts.
    pub struct Facet {
        pub id: String,
        pub name: String,
        #[cfg_attr(feature = "types", ts(inline))]
        pub kind: FacetKind,
        #[cfg_attr(feature = "types", ts(inline))]
        pub unit: Unit,
        pub values: Vec<FacetValue>,
        pub range: Option<FacetRange>,
    }

    /// What kind of limit was read in the text.
    #[derive(Copy, Eq)]
    #[serde(rename_all = "lowercase")]
    pub enum ReadingKind { Price, Width, Depth, Height, Length, Colour, For, Sale, Sort }

    /// A limit that was read in the text.
    pub struct Reading {
        #[cfg_attr(feature = "types", ts(inline))]
        pub kind: ReadingKind,
        /// Lowest price or length.
        pub label_from: Option<u32>,
        /// Highest price or length.
        pub label_to: Option<u32>,
        /// The colour, the attribute value or the sort.
        pub value: Option<String>,
        /// The exact words.
        pub phrase: String,
        /// The text without these words.
        pub without: String,
    }

    /// A query with one limit less that has a result.
    pub struct Rescue { pub drop: String, pub label: String, pub total: u32, pub query: Query }

    /// A typing mistake that was repaired.
    #[derive(Eq)]
    pub struct Correction { pub from: String, pub to: String }

    /// One page of products and what the shopper can do next.
    pub struct Listing {
        pub total: u32,
        pub page: u32,
        pub pages: u32,
        pub cards: Vec<Card>,
        pub facets: Vec<Facet>,
        pub readings: Vec<Reading>,
        #[cfg_attr(feature = "types", ts(inline))]
        pub corrected: Vec<Correction>,
        /// True: no product has all the words, these have most of them.
        pub partial: bool,
        pub rescue: Vec<Rescue>,
        pub near: Vec<Card>,
    }

    /// A category that has results.
    pub struct FoundCategory {
        pub department: String,
        pub category: String,
        pub name: String,
        pub count: u32,
    }

    /// What the search box offers during typing.
    pub struct Suggestions {
        #[cfg_attr(feature = "types", ts(inline))]
        pub corrected: Vec<Correction>,
        pub searches: Vec<String>,
        #[cfg_attr(feature = "types", ts(inline))]
        pub categories: Vec<FoundCategory>,
        pub cards: Vec<Card>,
        pub total: u32,
    }

    /// Products to show beside a product.
    pub struct Related { pub together: Vec<Card>, pub similar: Vec<Card> }

    /// One colour of a product in one size.
    pub struct Choice {
        pub sku: String,
        /// Id of the colour.
        pub colour: String,
        /// Id of the size, none when there is one size only.
        pub size: Option<String>,
        pub price: u32,
        pub was: Option<u32>,
        /// Units left.
        pub left: u32,
    }

    /// One line of the cart or of an order.
    pub struct Line {
        pub sku: String,
        pub item: u32,
        pub slug: String,
        pub name: String,
        pub maker: String,
        pub department: String,
        pub category: String,
        pub colour: String,
        pub colour_name: String,
        pub swatch: String,
        pub size_name: Option<String>,
        pub photo: Photo,
        pub size: Size,
        pub size_class: u32,
        pub price: u32,
        pub was: Option<u32>,
        pub qty: u32,
        /// The most that can be in the cart.
        pub max: u32,
        pub total: u64,
        /// Units left in the store.
        pub stock: u32,
        pub large: bool,
    }

    /// A way to deliver. `price` is the normal price; it is not asked when `free`.
    pub struct DeliveryChoice {
        pub id: String,
        pub name: String,
        /// Working days, first and last.
        pub days: [u32; 2],
        pub price: u32,
        pub free: bool,
        pub on: bool,
    }

    /// A discount code in use.
    #[derive(Eq)]
    pub struct Promo { pub code: String, pub text: String, pub amount: u64 }

    /// The cart with all its sums.
    pub struct Cart {
        pub lines: Vec<Line>,
        pub later: Vec<Line>,
        pub count: u32,
        /// With the old prices of offers.
        pub list_total: u64,
        /// With today's prices.
        pub subtotal: u64,
        #[cfg_attr(feature = "types", ts(inline))]
        pub promo: Option<Promo>,
        pub promo_problem: Option<String>,
        pub delivery: Vec<DeliveryChoice>,
        pub delivery_price: u32,
        /// Cents missing for free delivery.
        pub to_free: Option<u64>,
        pub total: u64,
        pub g: u64,
        pub large: bool,
        pub undo: Option<String>,
        pub redo: Option<String>,
        pub notices: Vec<String>,
    }

    /// Where an order is.
    #[derive(Copy, Eq)]
    #[serde(rename_all = "kebab-case")]
    pub enum Step {
        Placed,
        Packed,
        Sent,
        Arriving,
        Delivered,
        Cancelled,
        ReturnAsked,
        Returned,
    }

    /// Where an order goes.
    #[derive(Eq, Default)]
    #[serde(default)]
    pub struct Address {
        pub name: String,
        pub line1: String,
        pub line2: String,
        pub city: String,
        pub region: String,
        pub postcode: String,
        pub country: String,
    }

    /// A step and when it was taken.
    #[derive(Copy, Eq)]
    pub struct StepTime { pub step: Step, pub at: i64 }

    /// A placed order.
    pub struct Order {
        pub number: String,
        pub at: i64,
        pub step: Step,
        #[cfg_attr(feature = "types", ts(inline))]
        pub steps: Vec<StepTime>,
        pub next: Vec<Step>,
        pub lines: Vec<Line>,
        pub list_total: u64,
        pub subtotal: u64,
        #[cfg_attr(feature = "types", ts(inline))]
        pub promo: Option<Promo>,
        pub delivery: DeliveryChoice,
        pub delivery_price: u32,
        pub total: u64,
        /// First and last delivery day.
        pub promise: [i64; 2],
        pub email: String,
        pub address: Address,
        pub note: String,
        pub can_cancel: bool,
        pub can_return: bool,
        pub return_until: Option<i64>,
        /// True for the made-up orders of the desk.
        pub sample: bool,
    }

    /// How a product fits compared with its size.
    #[derive(Copy, Eq)]
    #[serde(rename_all = "lowercase")]
    pub enum Fit { Smaller, Expected, Larger }

    /// A review by this visitor.
    #[derive(Eq)]
    pub struct Review {
        pub item: u32,
        pub stars: u32,
        #[cfg_attr(feature = "types", ts(inline))]
        pub fit: Fit,
        pub title: String,
        pub text: String,
        pub name: String,
        pub at: i64,
    }

    /// Everything that belongs to this visitor.
    pub struct Shop {
        pub cart: Cart,
        pub saved: Vec<Card>,
        pub recent: Vec<Card>,
        pub compare: Vec<Card>,
        pub orders: Vec<Order>,
        pub reviews: Vec<Review>,
        pub notices: Vec<String>,
    }

    /// One thing that happens in the shop.
    #[serde(tag = "type", rename_all = "kebab-case", try_from = "FlatEvent")]
    pub enum Event {
        Add { sku: String, qty: u32 },
        Qty { sku: String, qty: u32 },
        Remove { sku: String },
        Later { sku: String },
        ToCart { sku: String },
        RemoveLater { sku: String },
        Empty,
        Undo,
        Redo,
        Promo { code: String },
        NoPromo,
        Delivery { id: String },
        Place { at: i64, email: String, address: Address, note: String },
        Step { number: String, to: Step, at: i64 },
        Reorder { number: String },
        Save { item: u32, on: bool },
        Compare { item: u32, on: bool },
        NoCompare,
        View { item: u32 },
        ForgetViews,
        Review {
            item: u32,
            stars: u32,
            fit: String,
            title: String,
            text: String,
            name: String,
            at: i64,
        },
        RemoveReview { item: u32 },
        Stock { sku: String, count: u32 },
        Price { item: u32, price: u32, was: Option<u32> },
    }

    /// How many orders wait at each point.
    #[derive(Copy, Eq, Default)]
    pub struct DeskCounts {
        pub to_pack: u32,
        pub to_send: u32,
        pub on_the_way: u32,
        pub returns: u32,
        /// Colours and sizes with nothing left.
        pub sold_out: u32,
        /// Colours and sizes that will be sold out in two weeks.
        pub soon: u32,
    }

    /// Something that will be sold out soon.
    pub struct LowStock {
        pub sku: String,
        pub item: u32,
        pub slug: String,
        pub name: String,
        /// Colour and size.
        pub variant: String,
        pub photo: Photo,
        pub stock: u32,
        pub sold_30: u32,
        /// How long the stock lasts at this speed.
        pub days_left: Option<u32>,
    }

    /// The sales of one day.
    #[derive(Copy, Eq, Default)]
    pub struct DeskDay { pub ago: u32, pub orders: u32, pub units: u32, pub revenue: u64 }

    /// The sales of one department.
    #[derive(Eq)]
    pub struct DeskDepartment { pub id: String, pub name: String, pub units: u32, pub revenue: u64 }

    /// A product that sells well.
    pub struct TopProduct { pub card: Card, pub units: u32, pub revenue: u64 }

    /// The view of the people who run the store.
    pub struct Desk {
        /// To pack and to send, the most urgent first.
        pub queue: Vec<Order>,
        /// On the way to the customer or back to the store, the latest change first.
        pub moving: Vec<Order>,
        #[cfg_attr(feature = "types", ts(inline))]
        pub counts: DeskCounts,
        #[cfg_attr(feature = "types", ts(inline))]
        pub low: Vec<LowStock>,
        #[cfg_attr(feature = "types", ts(inline))]
        pub days: Vec<DeskDay>,
        #[cfg_attr(feature = "types", ts(inline))]
        pub departments: Vec<DeskDepartment>,
        #[cfg_attr(feature = "types", ts(inline))]
        pub top: Vec<TopProduct>,
    }
}

impl Default for Query {
    fn default() -> Self {
        Self {
            text: String::new(),
            department: None,
            filters: Filters::default(),
            sort: Sort::Best,
            page: 1,
            per_page: 24,
        }
    }
}
