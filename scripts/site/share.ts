// The picture that a chat or a social network shows for a link to a product: the product on the
// colour of its size, on a rod as long as the product is wide in the photo.
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";
import type { Photo } from "../../web/src/engine/types.ts";

const [W, H, FLOOR, TALL, WIDE] = [1200, 630, 548, 470, 1000];
const tokens = readFileSync("web/src/styles/tokens.css", "utf8");
const colour = (name: string, n: number) => tokens.match(new RegExp(`--${name}-${n}: (#\\w+)`))![1]!;

/** Ticks at round lengths, never closer than 14 dots. */
function ticks(width: number, mm: number): string {
  const step = [10, 50, 100, 200, 500, 1000].find((s) => (s / mm) * width >= 14) ?? mm;
  let out = "";
  for (let at = step; at < mm; at += step) out += `<rect x="${((at / mm) * width).toFixed(1)}" width="2" height="9"/>`;
  return out;
}

export async function shareImage(photo: Photo, rod: number, to: string) {
  const box = photo.box ?? [0, 0, 1, 1];
  const [w, h] = [(box[2] - box[0]) * photo.w, (box[3] - box[1]) * photo.h];
  const scale = Math.min(TALL / h, WIDE / w);
  const [width, height] = [Math.round(w * scale), Math.round(h * scale)];
  const cut = await sharp(`web/public${photo.src}.avif`)
    .extract({ left: Math.floor(box[0] * photo.w), top: Math.floor(box[1] * photo.h), width: Math.floor(w), height: Math.floor(h) })
    .resize(width, height, { fit: "fill" }).ensureAlpha().raw().toBuffer();
  const left = Math.round((W - width) / 2);
  const bar = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><g transform="translate(${left} ${FLOOR + 8})"><rect width="${width}" height="26" rx="4" fill="${colour("rod", rod)}"/><g fill="${colour("on", rod)}" opacity=".75">${photo.mm ? ticks(width, photo.mm) : ""}</g></g></svg>`;
  mkdirSync(dirname(to), { recursive: true });
  await sharp({ create: { width: W, height: H, channels: 3, background: colour("wash", rod) } })
    .composite([{ input: cut, raw: { width, height, channels: 4 }, left, top: FLOOR - height }, { input: Buffer.from(bar), left: 0, top: 0 }])
    .jpeg({ quality: 80, mozjpeg: false }).toFile(to);
}

/** Ten at a time: sharp uses all cores by itself. */
export async function shareImages(list: { slug: string; photo: Photo; rod: number }[], out: string) {
  const queue = [...list];
  await Promise.all(Array.from({ length: 10 }, async () => {
    for (let p = queue.pop(); p; p = queue.pop()) await shareImage(p.photo, p.rod, join(out, `${p.slug}.jpg`));
  }));
}
