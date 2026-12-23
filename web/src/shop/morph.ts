// The photo of a card grows into the photo of the product page. The browser does the move;
// this file only names the element that both pages share.
let last: HTMLElement | undefined;

export function morph(tile: HTMLElement | undefined) {
  if (last) last.style.viewTransitionName = "";
  last = tile;
  if (tile) tile.style.viewTransitionName = "product-photo";
}
