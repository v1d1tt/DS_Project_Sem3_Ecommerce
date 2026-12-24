//! The filter panel: which values a shopper can still pick, and how many
//! products each one gives.

use crate::bits::Bits;
use crate::catalog::{AttributeKind, Catalog};
use crate::filters::{Key, Limits, Sets, attribute_range};
use crate::index::{Column, Index, Value};
use crate::order::sort_by;
use crate::types::{Facet, FacetKind, FacetRange, FacetValue, Unit};

/// Makers and materials: more than this many is a wall of names.
const MOST: usize = 12;
/// A number attribute with more values than this becomes a slider.
const MOST_NUMBERS: usize = 6;

/// All facets of a listing, in the order of the page.
pub fn facets(catalog: &Catalog, index: &Index, sets: &Sets, limits: &Limits) -> Vec<Facet> {
    let f = &limits.filters;
    let on = |ids: &[String]| {
        let ids = ids.to_vec();
        move |v: &Value| ids.contains(&v.id)
    };
    let classes: Vec<String> = f.size_class.iter().map(u32::to_string).collect();
    let mut out = vec![
        list(
            ("category", "Category", FacetKind::List),
            &index.category.list,
            &sets.without(Key::Category),
            on(&f.category),
        ),
        list(
            ("size_class", "Size", FacetKind::Size),
            &index.size_class.list,
            &sets.without(Key::SizeClass),
            on(&classes),
        ),
        list(
            ("colour", "Colour", FacetKind::Colour),
            &index.colour.list,
            &sets.without(Key::Colour),
            on(&f.colour),
        ),
        slider(
            ("price", "Price", Unit::Cents),
            &index.price,
            &sets.without(Key::Price),
            limits.ends(Key::Price),
        ),
    ];
    let mut wanted = vec![false; catalog.attributes.len()];
    for c in index
        .category
        .list
        .iter()
        .filter(|c| c.bits.meets(&sets.all))
    {
        for category in catalog.categories.iter().filter(|x| x.id == c.id) {
            for (i, a) in catalog.attributes.iter().enumerate() {
                wanted[i] |= category.attributes.contains(&a.id);
            }
        }
    }
    for (i, a) in catalog.attributes.iter().enumerate() {
        let chosen = f.attributes.get(&a.id).filter(|v| !v.is_empty());
        if wanted[i] || chosen.is_some() {
            out.push(attribute(catalog, index, i, sets, chosen));
        }
    }
    for (id, name, values, key, chosen) in [
        ("maker", "Maker", &index.maker, Key::Maker, &f.maker),
        (
            "material",
            "Material",
            &index.material,
            Key::Material,
            &f.material,
        ),
    ] {
        let facet = list(
            (id, name, FacetKind::List),
            &values.list,
            &sets.without(key),
            on(chosen),
        );
        out.push(facet.map(|mut facet| {
            // Most products first; a value that is on always stays in sight.
            sort_by(&mut facet.values, &|a, b| {
                (b.on, b.count).cmp(&(a.on, a.count))
            });
            facet.values.truncate(MOST.max(chosen.len()));
            sort_by(&mut facet.values, &|a, b| {
                b.count.cmp(&a.count).then(a.name.cmp(&b.name))
            });
            facet
        }));
    }
    out.push(rating(index, &sets.without(Key::Rating), f.rating));
    for (id, name, key, bits, on) in [
        ("sale", "On offer", Key::Sale, &index.sale, f.sale),
        (
            "in_stock",
            "In stock",
            Key::InStock,
            &index.in_stock,
            f.in_stock,
        ),
        ("is_new", "New", Key::IsNew, &index.is_new, f.is_new),
    ] {
        out.push(flag((id, name), bits, &sets.without(key), on));
    }
    out.into_iter().flatten().collect()
}

fn facet(id: &str, name: &str, kind: FacetKind, values: Vec<FacetValue>) -> Facet {
    Facet {
        id: id.into(),
        name: name.into(),
        kind,
        unit: Unit::None,
        values,
        range: None,
    }
}

/// A choice from a list. One value alone is no choice, unless it is on.
fn list(
    (id, name, kind): (&str, &str, FacetKind),
    values: &[Value],
    within: &Bits,
    on: impl Fn(&Value) -> bool,
) -> Option<Facet> {
    let counted = values.iter().map(|v| FacetValue {
        id: v.id.clone(),
        name: v.name.clone(),
        count: v.bits.shared(within),
        on: on(v),
        swatch: v.swatch.clone(),
    });
    let values: Vec<FacetValue> = counted.filter(|v| v.on || v.count > 0).collect();
    let useful = values.iter().any(|v| v.on) || values.len() >= 2;
    useful.then(|| facet(id, name, kind, values))
}

/// A slider. One number alone needs no slider, unless it is set.
fn slider(
    (id, name, unit): (&str, &str, Unit),
    column: &Column,
    within: &Bits,
    chosen: Option<(u32, u32)>,
) -> Option<Facet> {
    let spread = column.spread(within);
    if chosen.is_none() && spread.as_ref().is_none_or(|s| s.min == s.max) {
        return None;
    }
    let mut out = facet(id, name, FacetKind::Range, Vec::new());
    out.unit = unit;
    out.range = Some(FacetRange {
        min: spread.as_ref().map_or(0, |s| s.min),
        max: spread.as_ref().map_or(0, |s| s.max),
        from: chosen.map(|c| c.0).filter(|&v| v > 0),
        to: chosen.map(|c| c.1).filter(|&v| v < u32::MAX),
        bars: spread.map_or_else(|| vec![0; 16], |s| s.bars),
    });
    Some(out)
}

fn attribute(
    catalog: &Catalog,
    index: &Index,
    at: usize,
    sets: &Sets,
    chosen: Option<&Vec<String>>,
) -> Option<Facet> {
    let a = &catalog.attributes[at];
    let own = &index.attributes[at];
    let within = sets.without(Key::Attribute(at));
    let none = Vec::new();
    let chosen = chosen.unwrap_or(&none);
    if let Some(column) = &own.column {
        let different = own.values.list.iter().filter(|v| v.bits.meets(&within));
        // Single numbers that are on need a list: a slider cannot show them.
        let single = chosen.iter().any(|v| attribute_range(v).is_none());
        if different.count() > MOST_NUMBERS && !single {
            let unit = match a.kind {
                AttributeKind::Cm => Unit::Mm,
                AttributeKind::Litre => Unit::Ml,
                AttributeKind::Kg => Unit::G,
                AttributeKind::Number | AttributeKind::Choice => Unit::None,
            };
            let range = chosen.iter().find_map(|v| attribute_range(v));
            return slider((&a.id, &a.name, unit), column, &within, range);
        }
    }
    let ranges: Vec<Bits> = match &own.column {
        Some(c) => chosen
            .iter()
            .filter_map(|v| attribute_range(v))
            .map(|ends| c.between(ends))
            .collect(),
        None => Vec::new(),
    };
    // A value inside a chosen range is on as well.
    let on = |v: &Value| chosen.contains(&v.id) || ranges.iter().any(|r| v.bits.meets(r));
    list(
        (&a.id, &a.name, FacetKind::List),
        &own.values.list,
        &within,
        on,
    )
}

fn rating(index: &Index, within: &Bits, chosen: Option<f64>) -> Option<Facet> {
    let value = |least: u32| FacetValue {
        id: least.to_string(),
        name: format!("{least} and up"),
        count: index.rating.between((least * 10, u32::MAX)).shared(within),
        on: chosen == Some(f64::from(least)),
        swatch: None,
    };
    let values = vec![value(4), value(3)];
    let useful = values.iter().any(|v| v.on) || values.iter().all(|v| v.count > 0);
    useful.then(|| facet("rating", "Rating", FacetKind::List, values))
}

/// Yes or no. It only helps when some products have it and some do not.
fn flag((id, name): (&str, &str), bits: &Bits, within: &Bits, on: bool) -> Option<Facet> {
    let count = bits.shared(within);
    let useful = on || (count > 0 && count < within.count());
    let value = FacetValue {
        id: id.into(),
        name: name.into(),
        count,
        on,
        swatch: None,
    };
    useful.then(|| facet(id, name, FacetKind::Flag, vec![value]))
}
