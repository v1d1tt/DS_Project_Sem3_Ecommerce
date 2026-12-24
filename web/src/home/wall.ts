// The order of the departments on the home page.
import type { DepartmentInfo } from "../shop/catalogue";

/** Rows of departments that add up to ten. The next row has no colour of the row above it, as far as that is possible. */
export function rowsOf(departments: DepartmentInfo[]): DepartmentInfo[][] {
  const left = [...departments].sort((a, b) => b.rod - a.rod);
  const rows: DepartmentInfo[][] = [];
  while (left.length) {
    const row = [left.shift()!];
    for (let room = 10 - row[0]!.rod; room > 0;) {
      const at = left.findIndex((d) => d.rod <= room);
      if (at < 0) break;
      room -= left[at]!.rod;
      row.push(...left.splice(at, 1));
    }
    rows.push(row);
  }
  const out: DepartmentInfo[][] = [];
  while (rows.length) {
    const above = out[out.length - 1] ?? [];
    const at = rows.findIndex((row) => !row.some((d) => above.some((a) => a.rod === d.rod)));
    out.push(...rows.splice(Math.max(0, at), 1));
  }
  return out;
}

/** On a phone the departments are stairs, one step for each size. A second department of a size starts new stairs below. */
export const second = (departments: DepartmentInfo[], d: DepartmentInfo) => departments.find((x) => x.rod === d.rod) !== d;
