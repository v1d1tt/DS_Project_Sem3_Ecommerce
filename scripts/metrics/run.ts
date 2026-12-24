// npm run metrics: measures the numbers of docs/metrics.md. npm run metrics -- speed runs one part.
// The parts run one after the other, because each one needs the processor. Exit code 0: all were measured.
import { usePath } from "../engine/tools.ts";
import { rows } from "./report.ts";
import { dev } from "./dev.ts";
import { search } from "./search.ts";
import { speed } from "./speed.ts";
import { use } from "./use.ts";

const PARTS: Record<string, () => Promise<void>> = { speed, use, search, dev };
const wanted = process.argv.slice(2);
if (wanted.some((name) => !PARTS[name])) {
  console.error(`The parts are: ${Object.keys(PARTS).join(", ")}.`);
  process.exit(1);
}
usePath();
for (const name of wanted.length ? wanted : Object.keys(PARTS)) {
  console.error(`Measuring ${name}`);
  try {
    await PARTS[name]!();
  } catch (error) {
    console.error(`${name} was not measured: ${(error as Error).message}`);
    process.exitCode = 1;
  }
}
console.log(["", "| Metric | Value | Target |", "|---|---|---|", ...rows].join("\n"));
process.exit();
