// npm run engine: builds the Rust engine for the browser and writes the TypeScript types.
// The result is part of the repository (web/src/engine/pkg and types.ts), so work on pages
// needs only Node. npm run engine -- --check says if it was made from the Rust code as it is now.
import { execFileSync } from "node:child_process";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { MARK, PKG, fingerprint, isFresh, pinned, usePath, version } from "./tools.ts";

/** The most the compressed engine may weigh, in bytes. */
const LIMIT = 260_000;

if (process.argv.includes("--check")) {
  if (isFresh()) { console.log("engine ok: the built files match the Rust code"); process.exit(0); }
  console.error("The Rust code changed after the last engine build. Run: npm run engine");
  process.exit(1);
}

usePath();
const run = (command: string, args: string[]) => execFileSync(command, args, { stdio: "inherit" });

if (!version("cargo")) throw new Error("Rust is missing. Install it from https://rustup.rs, then run this again.");
if (version("wasm-bindgen") !== pinned()) run("bash", ["scripts/engine/install.sh"]);
// Keeps the folder names of this computer out of the built file.
process.env.CARGO_TARGET_WASM32_UNKNOWN_UNKNOWN_RUSTFLAGS = [[`${process.env.CARGO_HOME ?? resolve(process.env.HOME ?? "", ".cargo")}/registry/src`, "crates"], [process.cwd(), "."]].map(([from, to]) => `--remap-path-prefix=${from}=${to}`).join(" ");

run("cargo", ["run", "--quiet", "-p", "engine", "--example", "types", "--features", "types"]);
run("cargo", ["build", "--quiet", "--release", "--target", "wasm32-unknown-unknown", "-p", "engine-wasm"]);
run("wasm-bindgen", ["--target", "web", "--remove-name-section", "--remove-producers-section", "--out-dir", PKG, "--out-name", "engine", "target/wasm32-unknown-unknown/release/engine_wasm.wasm"]);

writeFileSync(MARK, fingerprint());
const size = gzipSync(readFileSync(`${PKG}/engine_bg.wasm`), { level: 9 }).length;
console.log(`engine ok: ${Math.round(statSync(`${PKG}/engine_bg.wasm`).size / 1000)} KB, ${Math.round(size / 1000)} KB compressed`);
if (size > LIMIT) throw new Error(`The compressed engine is larger than ${LIMIT / 1000} KB.`);
