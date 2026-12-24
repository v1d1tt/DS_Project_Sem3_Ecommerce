// Paints over a part of a source photo, so that nothing of it shows. The parts stand in
// catalog/retouch.json. scripts/photos/build.ts runs this before it cuts out or resizes a photo.
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import sharp from "sharp";

export interface Mark {
  /** Pixels of the source photo: a rectangle [left, top, right, bottom], or the corners x, y, x, y of a shape. */
  area: number[];
  /** Takes the grain from the pixels that lie this far to the right and down. */
  from?: [number, number];
  /** Draws each line through the shape in this direction from its one end to the other. For pipes and blades. */
  along?: [number, number];
  /** Paints only what differs this much from the colour of the shape, such as the letters on leather. */
  ink?: number;
  /** Fills the shape with white. For a reflection on the white ground. */
  white?: boolean;
}

export interface Pixels {
  data: Uint8Array;
  width: number;
  height: number;
}

/** The pixels whose middle lies inside the shape. */
function inside(area: number[], { width, height }: Pixels): number[] {
  const [a, b, c, d] = area as [number, number, number, number];
  const corners = area.length === 4 ? [a, b, c, b, c, d, a, d] : area;
  const xs = corners.filter((_, i) => i % 2 === 0);
  const ys = corners.filter((_, i) => i % 2 === 1);
  const found: number[] = [];
  for (let y = Math.max(1, Math.min(...ys)); y < Math.min(height - 1, Math.max(...ys)); y++) {
    for (let x = Math.max(1, Math.min(...xs)); x < Math.min(width - 1, Math.max(...xs)); x++) {
      let odd = false;
      for (let i = 0; i < xs.length; i++) {
        const [x0, y0, x1, y1] = [xs[i]!, ys[i]!, xs[(i + 1) % xs.length]!, ys[(i + 1) % ys.length]!];
        if (y0 > y + 0.5 !== y1 > y + 0.5 && x + 0.5 < x0 + ((y + 0.5 - y0) / (y1 - y0)) * (x1 - x0)) odd = !odd;
      }
      if (odd) found.push(y * width + x);
    }
  }
  return found;
}

/** The pixels of the shape that differ from its usual colour, and three pixels around each of them. */
function letters(hole: number[], { data, width }: Pixels, ink: number): number[] {
  const usual = [0, 1, 2].map((c) => hole.map((i) => data[i * 3 + c]!).sort((a, b) => a - b)[hole.length >> 1]!);
  const marked = new Set(hole.filter((i) => usual.some((value, c) => Math.abs(data[i * 3 + c]! - value) > ink)));
  const near = [-3, -2, -1, 0, 1, 2, 3];
  return hole.filter((at) => near.some((dy) => near.some((dx) => marked.has(at + dy * width + dx))));
}

/** Changes RGB pixels in place. */
export function paintOver(image: Pixels, { area, from, along, ink, white }: Mark): void {
  const { data, width } = image;
  const old = Uint8Array.from(data);
  const shape = inside(area, image);
  const hole = ink ? letters(shape, image, ink) : shape;
  if (white) {
    for (const at of hole) data.fill(255, at * 3, at * 3 + 3);
    return;
  }
  const holed = new Set(hole);
  for (let c = 0; c < 3; c++) {
    if (along) {
      const length = Math.hypot(...along);
      for (const at of hole) {
        const [x, y] = [at % width, Math.floor(at / width)];
        const end = (way: 1 | -1) => {
          for (let n = 1; ; n++) {
            const i = Math.round(y + (way * n * along[1]) / length) * width + Math.round(x + (way * n * along[0]) / length);
            if (!holed.has(i)) return { n, value: old[i * 3 + c]! };
          }
        };
        const [one, two] = [end(1), end(-1)];
        data[at * 3 + c] = Math.round((one.value * two.n + two.value * one.n) / (one.n + two.n));
      }
      continue;
    }
    // The hole gets the grain of another place (or none). What its rim still misses then spreads
    // smoothly over the hole: each pixel moves to the mean of its four neighbours until all are still.
    const shift = from ? from[1] * width + from[0] : 0;
    const grain = (i: number) => (from ? old[(i + shift) * 3 + c]! : 0);
    const rest = new Float64Array(width * image.height);
    let sum = 0;
    let rim = 0;
    for (const at of hole) for (const i of [at - 1, at + 1, at - width, at + width]) {
      if (holed.has(i)) continue;
      rest[i] = old[i * 3 + c]! - grain(i);
      sum += rest[i]!;
      rim++;
    }
    for (const at of hole) rest[at] = sum / rim;
    for (let round = 0, moved = 1; moved > 0.05 && round < 5000; round++) {
      moved = 0;
      for (const at of hole) {
        const step = 1.9 * ((rest[at - 1]! + rest[at + 1]! + rest[at - width]! + rest[at + width]!) / 4 - rest[at]!);
        rest[at]! += step;
        moved = Math.max(moved, Math.abs(step));
      }
    }
    for (const at of hole) data[at * 3 + c] = Math.max(0, Math.min(255, Math.round(grain(at) + rest[at]!)));
  }
}

/** Writes the photo with all marks painted over, as PNG, so that nothing is lost a second time. */
export async function retouch(from: string, to: string, marks: Mark[]): Promise<void> {
  const { data, info } = await sharp(from).toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const mark of marks) paintOver({ data, width: info.width, height: info.height }, mark);
  mkdirSync(dirname(to), { recursive: true });
  await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).png({ compressionLevel: 1 }).toFile(to);
}
