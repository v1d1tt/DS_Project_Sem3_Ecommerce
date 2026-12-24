// The test questions of the search run in Rust. The numbers come from what that test prints.
import { spawnSync } from "node:child_process";
import { version } from "../engine/tools.ts";
import { row } from "./report.ts";

export async function search() {
  if (!version("cargo")) throw new Error("Rust is missing. Get it from https://rustup.rs");
  const test = spawnSync("cargo", ["test", "-j", "3", "-p", "engine", "--test", "search", "shoppers_find_what_they_mean", "--", "--nocapture"], { encoding: "utf8" });
  const found = /in the first five: (\d+) of (\d+)/.exec(test.stdout);
  if (!found) throw new Error(test.stderr.trim());
  const [right, all] = [Number(found[1]), Number(found[2])];
  // A failed question lists the products that the search showed instead. An empty list is an empty page.
  const empty = (test.stderr.match(/got \[\]/g) ?? []).length;
  row("Search: right product in the first 5 results", `${right} of ${all}`, "95 % or more", right >= 0.95 * all);
  row("Search: test queries that end with an empty page", `${empty} of ${all}`, "0", !empty);
}
