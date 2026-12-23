//! What shoppers type, and what must be among the first five results.
//!
//! The right answers come from the catalogue, not from what the search returned.
//! Three first rows asked for things the store does not have (a mattress, a desk
//! of 40 inches, boots as the best "shoes for men") and were replaced.

mod common;

use common::store;
use engine::Engine;
use engine::types::{Card, Listing, Query};

/// The text, and a category or a part of a product name.
const TABLE: [(&str, &str); 84] = [
    // Plain words and plurals.
    ("sofa", "sofas"),
    ("sofas", "sofas"),
    ("rug", "rugs"),
    ("mirrors", "mirrors"),
    ("knife", "Knife block"),
    ("knives", "Knife block"),
    ("bookshelves", "bookcase"),
    ("claw hammer", "Claw hammer"),
    ("wine glasses", "Balloon wine glasses"),
    ("desk lamp", "Walton desk lamp"),
    ("chest of drawers", "chest of drawers"),
    ("dog bed", "dog bed"),
    ("shower head", "Round rain shower head"),
    ("bath towels", "Cotton bath towels"),
    ("bedside table", "Posy spindle bedside table"),
    ("coffee table", "coffee table"),
    ("keyboard", "Mechanical keyboard"),
    ("football goal", "Steel football goal"),
    ("ceiling fan", "Wood-blade ceiling fan"),
    ("phone stand", "Folding tablet and phone stand"),
    // The start of a word.
    ("ham", "Claw hammer"),
    ("kettleb", "Cast iron kettlebell"),
    ("microw", "microwave"),
    ("suitc", "suitcases"),
    ("neckl", "necklaces-bracelets"),
    // Typing mistakes.
    ("sneekers", "trainers"),
    ("hedphones", "audio"),
    ("chiar", "chair"),
    ("pilow", "Gusseted pillows"),
    ("suitecase", "suitcases"),
    ("kettel", "Cordless electric kettle"),
    ("nekclace", "necklaces-bracelets"),
    ("screwdrivr", "Ratchet screwdriver"),
    ("bakcpack", "backpacks"),
    ("miror", "mirrors"),
    ("vlevet chair", "velvet dining chair"),
    ("jhammock", "hammock"),
    // Words that mean the same.
    ("couch", "sofas"),
    ("sneakers", "trainers"),
    ("purse", "handbags"),
    ("nightstand", "bedside table"),
    ("trash can", "Soft-close pedal bin"),
    ("carry on", "suitcases"),
    ("dutch oven", "casserole pot"),
    ("spanner", "Adjustable wrench"),
    ("rucksack", "backpacks"),
    ("comforter", "duvet"),
    ("blanket", "throw"),
    ("skillet", "frying pan"),
    ("hand weights", "strength"),
    ("cat tower", "cat-trees"),
    ("plant pot", "vases-planters"),
    ("earbuds", "earphones"),
    ("stepladder", "Five-step ladder"),
    // Limits in the text.
    ("couch under $700", "Lindell loveseat"),
    ("mirror max 1 m high", "mirrors"),
    ("desk under 120 cm wide", "Nimbus narrow desk"),
    ("45 inch wide desk", "Nimbus narrow desk"),
    ("boots for women", "Celeste sock boot"),
    ("shoes for men", "smart-shoes"),
    ("boots for kids", "Rexford dinosaur boot"),
    ("lamp between $50 and $60", "Facet table lamp"),
    ("rugs on sale", "Diamond shag rug"),
    ("cheapest suitcase", "suitcases"),
    ("18 piece dinner set", "18-piece stoneware dinner set"),
    // Colours.
    ("blue rug", "rugs"),
    ("navy cushion", "Navy floral cushion"),
    ("gray sofa", "sofas"),
    ("black boots", "boots"),
    ("light blue rug", "rugs"),
    ("red sun canvas", "Red sun mountain canvas"),
    ("green velvet stool", "stools-benches"),
    // Makers and materials.
    ("yardstick hammer", "Claw hammer"),
    ("tilda voss", "Tilda Voss"),
    ("leather armchair", "leather"),
    ("oak table", "table"), // No table here is oak: any table will do.
    ("cast iron pan", "Cast iron saute pan"),
    ("wool rug", "wool rug"),
    // More words, small words, accents.
    ("a mug for my coffee please", "glasses-mugs"),
    ("café table", "coffee-side-tables"),
    ("lamp with a tripod", "Timberline tripod floor lamp"),
    ("something for the dog to sleep on dog bed", "dog bed"),
    ("bed sheets", "bedding"),
    ("usb c charger", "USB-C charger"),
];

fn is(card: &Card, wanted: &str) -> bool {
    let name = card.name.to_lowercase();
    card.category == wanted || card.maker == wanted || name.contains(&wanted.to_lowercase())
}

fn ask(engine: &mut Engine, text: &str) -> Listing {
    engine.browse(&Query {
        text: text.into(),
        per_page: 5,
        ..Query::default()
    })
}

#[test]
fn shoppers_find_what_they_mean() {
    let mut engine = store();
    let mut missed = Vec::new();
    let (mut first, mut all) = (0, 0);
    for (text, wanted) in TABLE {
        let found = ask(&mut engine, text).cards;
        let good = found.iter().filter(|c| is(c, wanted)).count();
        first += usize::from(found.first().is_some_and(|c| is(c, wanted)));
        all += usize::from(good > 0);
        if good == 0 {
            let names: Vec<&str> = found.iter().map(|c| c.name.as_str()).collect();
            missed.push(format!("{text:?} wants {wanted:?}, got {names:?}"));
        }
    }
    println!(
        "in the first five: {all} of {}, first: {first}",
        TABLE.len()
    );
    assert!(missed.is_empty(), "{}", missed.join("\n"));
}

#[test]
fn says_what_it_read_and_repaired() {
    let mut engine = store();
    let found = ask(&mut engine, "sneekers under $60");
    assert_eq!(
        (
            found.corrected[0].from.as_str(),
            found.corrected[0].to.as_str()
        ),
        ("sneekers", "sneakers")
    );
    assert_eq!(found.readings[0].phrase, "under $60");
    assert_eq!(found.readings[0].without, "sneekers");
    assert!(found.cards.iter().all(|c| c.price <= 6000));

    // A colour that nothing has stays a word; a name with a colour is a name.
    let found = ask(&mut engine, "red sun canvas");
    assert!(found.readings.is_empty() && found.cards[0].name.starts_with("Red sun"));

    // The colour of the question is the one on the card.
    let found = ask(&mut engine, "blue rug");
    for card in &found.cards {
        assert_eq!(card.colours[card.colour as usize].family, "blue");
    }

    // Small words alone ask nothing.
    assert_eq!(ask(&mut engine, "the").total, ask(&mut engine, "").total);
    // Nobody sells this: the best that is there, and it says so.
    assert!(ask(&mut engine, "purple submarine lamp").partial);
}

#[test]
fn no_result_comes_with_help() {
    let mut engine = store();
    let found = ask(&mut engine, "kettle under $5");
    assert_eq!(found.total, 0);
    assert!(found.rescue.iter().any(|r| r.query.text == "kettle"));
    assert!(found.near.iter().any(|c| c.name.contains("kettle")));
}
