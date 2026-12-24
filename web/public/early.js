// Runs before the first paint on pages that need the engine at once.
// 1. The ready-made HTML knows nothing about the filters in an address, so the parts that depend on
//    them stay hidden until the right ones are there. After 8 seconds they show anyway, for a visitor
//    whose scripts did not load.
// 2. The engine starts next to the other scripts and not after them. web/src/shop/store.ts takes it over.
const { engine, shop } = document.currentScript.dataset;
const asks = location.search.length > 1;
if (asks) {
  document.documentElement.classList.add("asks");
  setTimeout(() => document.documentElement.classList.remove("asks"), 8000);
}
if (asks || shop === "") {
  window.earlyEngine = new Worker(engine, { type: "module" });
  window.earlyEngine.onerror = () => { window.earlyEngine = undefined; };
}
