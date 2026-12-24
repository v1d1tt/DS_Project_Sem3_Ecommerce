// The order of the departments on the home page.
import type { DepartmentInfo } from "../shop/catalogue";

type Row = DepartmentInfo[];

/** The first order, from large to small, in which no row has a colour of the row above it. */
function order(rows: Row[], above: Row = []): Row[] | null {
  if (!rows.length) return [];
  for (const row of rows) {
    if (row.some((d) => above.some((a) => a.rod === d.rod))) continue;
    const rest = order(rows.filter((r) => r !== row), row);
    if (rest) return [row, ...rest];
  }
  return null;
}

/** Rows of departments that add up to ten. */
export function rowsOf(departments: DepartmentInfo[]): Row[] {
  const left = [...departments].sort((a, b) => b.rod - a.rod);
  const rows: Row[] = [];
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
  return order(rows) ?? rows;
}

/** On a phone the departments are stairs, one step for each size. A second department of a size starts new stairs below. */
export const second = (departments: DepartmentInfo[], d: DepartmentInfo) => departments.find((x) => x.rod === d.rod) !== d;
