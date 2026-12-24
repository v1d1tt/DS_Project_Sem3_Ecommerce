// Shoe sizes from the length of the foot. The last, the form that a shoe is made on, is 1.5 cm longer
// than the foot. EU sizes count its length in steps of 2/3 cm, UK sizes in steps of 1/3 inch.

export interface ShoeSize { eu: number; /** Length of the foot in mm. */ foot: number; uk: number }

const half = (n: number) => Math.round(n * 2) / 2;

/** EU sizes `from` to `to`. Kids' sizes in the UK end at 13, then the count starts again at 1. */
export function shoeSizes(from: number, to: number): ShoeSize[] {
  return Array.from({ length: to - from + 1 }, (_, i) => {
    const eu = from + i;
    const last = eu / 1.5;
    const steps = (last / 2.54) * 3 - 12;
    return { eu, foot: Math.round((last - 1.5) * 10), uk: half(steps < 13.75 ? steps : steps - 13) };
  });
}
