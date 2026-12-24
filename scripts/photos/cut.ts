// Cuts a product out of a plain white ground with nothing but sharp. For photos of new products on a
// computer without uv, and for pictures that are cut out already. scripts/photos/cutout.py does more:
// it finds the product with a model, so it also takes shadows and white products.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";

export const CACHE = ".cache/photos";
/** Where the cut-out of a photo is kept. `id` is the photo id in the source data set, or <item>/<file> for an own photo. */
export const cutoutPath = (id: string, mode?: string) => join(CACHE, "cutout", `${id.replace("/", "-").replace(/\.\w+$/, "")}${mode ? `.${mode}` : ""}.png`);

const SIDE = 1600;
/** White enough to be ground, 0 to 255. */
const WHITE = 244;

/** Writes the cut-out as PNG, and next to it the box of the product, like cutout.py. Says why when it cannot. */
export async function cutPlain(from: string, to: string): Promise<string | null> {
  const { data, info } = await sharp(from).rotate().resize(SIDE, SIDE, { fit: "inside", withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const isCut = data.some((value, i) => i % 4 === 3 && value < 128);
  if (!isCut) {
    // White that touches the border is ground. White inside the product stays.
    const ground = new Uint8Array(w * h);
    const next: number[] = [];
    const visit = (i: number) => {
      if (ground[i] || Math.min(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!) < WHITE) return;
      ground[i] = 1;
      next.push(i);
    };
    for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
    const border = next.length / (2 * (w + h));
    if (border < 0.6) return "The photo needs a plain white ground, or no ground at all.";
    while (next.length) {
      const i = next.pop()!;
      const x = i % w;
      if (x > 0) visit(i - 1);
      if (x < w - 1) visit(i + 1);
      if (i >= w) visit(i - w);
      if (i < w * (h - 1)) visit(i + w);
    }
    for (let i = 0; i < w * h; i++) if (ground[i]) data[i * 4 + 3] = 0;
  }
  let [left, top, right, bottom] = [w, h, 0, 0];
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3]! < 16) continue;
    const x = i % w;
    const y = (i - x) / w;
    left = Math.min(left, x); right = Math.max(right, x + 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
  }
  if (right <= left) return "The photo is empty.";
  mkdirSync(dirname(to), { recursive: true });
  await sharp(data, { raw: { width: w, height: h, channels: 4 } }).extract({ left, top, width: right - left, height: bottom - top }).png().toFile(to);
  writeFileSync(`${to}.json`, JSON.stringify({ box: [0, 0, 1, 1] }));
  return null;
}
