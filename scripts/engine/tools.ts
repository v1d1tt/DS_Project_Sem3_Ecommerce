// What scripts/engine/build.ts and scripts/engine/vite.ts share.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, globSync, readFileSync } from "node:fs";
import { delimiter, resolve } from "node:path";

/** The built engine. It is part of the repository, so work on pages needs only Node. */
export const PKG = "web/src/engine/pkg";
export const TYPES = "web/src/engine/types.ts";
/** The fingerprint of the Rust code that the built engine comes from. */
export const MARK = `${PKG}/made-from.txt`;
const SOURCE = "{engine/src/**/*.rs,engine-wasm/src/**/*.rs,engine/examples/types.rs,{engine,engine-wasm}/Cargo.toml,Cargo.toml,rust-toolchain.toml}";

export function fingerprint(): string {
  const hash = createHash("sha256");
  for (const file of globSync(SOURCE).sort()) hash.update(`${file}\n${readFileSync(file, "utf8")}\n`);
  return `${hash.digest("hex")}\n`;
}
export const isFresh = () => existsSync(MARK) && readFileSync(MARK, "utf8") === fingerprint();

/** Finds the tools in the places where Rust and scripts/engine/install.sh put them. */
export function usePath() {
  process.env.PATH = [resolve(".tools/bin"), resolve(process.env.HOME ?? "", ".cargo/bin"), "/opt/homebrew/opt/rustup/bin", process.env.PATH].join(delimiter);
}
export function version(command: string): string | undefined {
  try { return execFileSync(command, ["--version"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().split(" ")[1]; } catch { return undefined; }
}
/** wasm-bindgen must have the version of the crate. */
export const pinned = () => readFileSync("engine-wasm/Cargo.toml", "utf8").match(/wasm-bindgen = "=([\d.]+)"/)![1]!;
