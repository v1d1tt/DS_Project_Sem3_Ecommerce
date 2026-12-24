// npm run pictures: takes the picture for links to the home page (web/public/share.jpg) from the
// built site. Run `npm run build` first.
import { chromium } from "@playwright/test";
import { preview } from "vite";

const server = await preview({ preview: { port: 4199, strictPort: true }, logLevel: "silent" });
const browser = await chromium.launch();
const at = "http://localhost:4199";

const home = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce", bypassCSP: true });
await home.goto(at, { waitUntil: "networkidle" });
await home.addStyleTag({ content: `
  body > *:not(#app), #app > *:not(main), #main > div > *:not(.lineup), .lineup .rods, .lineup .words p, .lineup .do, .lineup .marks { display: none !important; }
  .lineup { height: 630px !important; min-height: 0 !important; }
  .lineup .words { padding-top: 6.5rem !important; }
  body > .logo:not(#app) { position: fixed; left: 2.7rem; top: 2.6rem; display: inline-flex !important; }
` });
await home.evaluate(() => { document.body.append(document.querySelector(".logo")!); dispatchEvent(new Event("resize")); });
await home.waitForTimeout(800);
await home.screenshot({ path: "web/public/share.jpg", type: "jpeg", quality: 86 });

await browser.close();
await server.close();
console.log("pictures ok: web/public/share.jpg");
