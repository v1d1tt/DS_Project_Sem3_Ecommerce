// Runs before the first paint, only on pages with filters. The ready-made list knows nothing about
// the filters in the address, so it stays hidden until the right one is there. After 8 seconds it
// shows anyway, for a visitor whose scripts did not load.
if (location.search.length > 1) {
  document.documentElement.classList.add("asks");
  setTimeout(() => document.documentElement.classList.remove("asks"), 8000);
}
