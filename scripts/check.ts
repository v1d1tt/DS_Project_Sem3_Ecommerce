// npm run check: all checks at the same time. npm run check -- web and npm run check -- rust run one part.
// Only a check that fails prints its output.
import { spawn } from "node:child_process";
import { usePath, version } from "./engine/tools.ts";

const RUST: [string, string][] = [
  ["Rust format", "cargo fmt --all --check || (echo Run: cargo fmt --all && exit 1)"],
  ["Rust lint", "cargo clippy --quiet --workspace --all-targets -- -D warnings"],
  ["Rust tests", "cargo test --quiet --workspace"],
];
const WEB: [string, string][] = [
  ["Engine files", "node scripts/engine/build.ts --check"],
  ["Page types", "vue-tsc --noEmit -p tsconfig.app.json"],
  ["Script types", "vue-tsc --noEmit -p tsconfig.node.json"],
  ["Web lint", "oxlint --deny-warnings web/src scripts e2e"],
  ["Unit tests", "vitest run"],
];

usePath();
const part = process.argv[2];
const jobs = part === "rust" ? RUST : part === "web" ? WEB : [...WEB, ...RUST];
const start = performance.now();
const seconds = (from: number) => `${((performance.now() - from) / 1000).toFixed(1)} s`.padStart(7);
const failed: { name: string; output: string }[] = [];

function run([name, command]: [string, string]): Promise<void> {
  return new Promise((done) => {
    const from = performance.now();
    const child = spawn(command, { shell: true, env: { ...process.env, ...(process.stdout.isTTY ? { FORCE_COLOR: "1" } : { NO_COLOR: "1" }) } });
    let output = "";
    child.stdout.on("data", (text) => { output += text; });
    child.stderr.on("data", (text) => { output += text; });
    child.on("close", (code) => {
      console.log(`${code ? "FAILED" : "ok    "} ${name.padEnd(13)}${seconds(from)}`);
      if (code) failed.push({ name, output: output.trim() });
      done();
    });
  });
}

const rust = jobs.some((j) => RUST.includes(j)) && !version("cargo");
if (rust && part === "rust") { console.error("Rust is missing. Get it from https://rustup.rs"); process.exit(1); }
// The web checks read the files that this one writes. The Rust tests have their own copy.
if (part !== "rust") await run(["Catalogue", "node scripts/catalog/build.ts"]);
if (!failed.length) await Promise.all(jobs.filter((j) => !rust || !RUST.includes(j)).map(run));
if (rust) console.log("skipped the Rust checks: Rust is not installed. You need it only for changes in engine/.");
for (const f of failed) console.error(`\n${f.name}\n${f.output}`);
console.log(`\n${failed.length ? `${failed.length} failed: ${failed.map((f) => f.name.toLowerCase()).join(", ")}` : "All checks passed"},${seconds(start).replace(/ +/, " ")}`);
process.exit(failed.length ? 1 : 0);
