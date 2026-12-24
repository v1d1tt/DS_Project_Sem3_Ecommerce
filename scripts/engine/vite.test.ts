// @vitest-environment node
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { firstError } from "./vite.ts";

const CARGO = `warning: unused variable: \`a\`
 --> engine/src/text.rs:3:9

error[E0425]: cannot find value \`nothing\` in this scope
  --> engine/src/order.rs:38:23
   |
38 | fn broken2() -> u32 { nothing }
   |                       ^^^^^^^ not found in this scope

error[E0308]: mismatched types
  --> engine/src/order.rs:37:22
   |
37 | fn broken() -> u32 { "x" }
   |                ---   ^^^ expected \`u32\`, found \`&str\`

Some errors have detailed explanations: E0308, E0425.
For more information about an error, try \`rustc --explain E0308\`.
error: could not compile \`engine\` (lib) due to 2 previous errors`;

it("shows only the first Rust error, with its place", () => {
  expect(firstError(CARGO)).toEqual({
    message: "error[E0425]: cannot find value `nothing` in this scope (and 1 more)",
    loc: { file: resolve("engine/src/order.rs"), line: 38, column: 23 },
    frame: "   |\n38 | fn broken2() -> u32 { nothing }\n   |                       ^^^^^^^ not found in this scope",
  });
});

it("shows all of an output that it does not know", () => {
  expect(firstError("error: could not compile `engine`: linker not found\n")).toEqual({ message: "error: could not compile `engine`: linker not found" });
  expect(firstError("spawn wasm-bindgen ENOENT")).toEqual({ message: "spawn wasm-bindgen ENOENT" });
});
