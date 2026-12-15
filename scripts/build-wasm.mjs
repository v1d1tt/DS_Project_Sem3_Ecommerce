// Builds engine-wasm for the browser and writes the JS glue to web/src/wasm/pkg.
// Needs: the Rust toolchain from rust-toolchain.toml and wasm-bindgen-cli at the
// exact version pinned in engine-wasm/Cargo.toml (`npm run setup` installs it).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { delimiter, resolve } from "node:path";

const pinned = readFileSync("engine-wasm/Cargo.toml", "utf8").match(/wasm-bindgen = "=([\d.]+)"/)[1];
// Prefer the pinned CLI from `npm run setup`.
process.env.PATH = [resolve(".tools/bin"), resolve(process.env.HOME ?? "", ".cargo/bin"), process.env.PATH].join(delimiter);
const run = (cmd, args) => execFileSync(cmd, args, { stdio: "inherit" });

let installed = "";
try {
  installed = execFileSync("wasm-bindgen", ["--version"], { encoding: "utf8" }).trim().split(" ")[1];
} catch {
  console.error("wasm-bindgen not found. Run: npm run setup");
  process.exit(1);
}
if (installed !== pinned) {
  console.error(`wasm-bindgen ${installed} found, ${pinned} needed. Run: npm run setup`);
  process.exit(1);
}

run("cargo", ["build", "--release", "--target", "wasm32-unknown-unknown", "-p", "engine-wasm"]);
run("wasm-bindgen", [
  "--target", "web",
  "--out-dir", "web/src/wasm/pkg",
  "--out-name", "engine",
  "target/wasm32-unknown-unknown/release/engine_wasm.wasm",
]);
console.log("wasm ok");
