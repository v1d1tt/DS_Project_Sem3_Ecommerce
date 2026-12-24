// npm start: installs what is missing and starts the store. It needs nothing but Node.
// Plain JavaScript, so that an old Node can still say what is wrong.
import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";

const LEAST = 24;
if (Number(process.versions.node.split(".")[0]) < LEAST) {
  console.error(`Yardstick needs Node ${LEAST} or newer. This is Node ${process.versions.node}. Get it from https://nodejs.org`);
  process.exit(1);
}
const shell = process.platform === "win32";
const installed = "node_modules/.package-lock.json";
if (!existsSync(installed) || statSync("package-lock.json").mtimeMs > statSync(installed).mtimeMs) {
  console.log("First start: installing packages.");
  const { status } = spawnSync("npm", ["ci", "--no-audit", "--no-fund", "--loglevel=error"], { stdio: "inherit", shell });
  if (status !== 0) process.exit(status ?? 1);
}
const open = process.stdout.isTTY && !process.env.CI ? ["--open"] : [];
process.exit(spawnSync("npx", ["vite", ...open, ...process.argv.slice(2)], { stdio: "inherit", shell }).status ?? 0);
