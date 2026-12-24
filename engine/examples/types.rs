//! Writes the TypeScript types of the bridge:
//! `cargo run -p engine --example types --features types [-- path]`.

fn main() -> std::io::Result<()> {
    let default = concat!(env!("CARGO_MANIFEST_DIR"), "/../web/src/engine/types.ts");
    let path = std::env::args().nth(1).unwrap_or_else(|| default.into());
    let head = "// Made from engine/src/types.rs by `cargo run -p engine --example types --features types`.\n// Do not edit by hand.\n\n";
    std::fs::write(path, head.to_string() + &engine::types::typescript())
}
