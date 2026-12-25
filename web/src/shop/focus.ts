// When the part with the focus goes away (a line of the cart, a button that did its work), the
// keyboard goes on at the thing that took its place, and not at the top of the page.

const CAN = "a[href], button, input, select, textarea, summary, [tabindex]";
const usable = (e: HTMLElement) => e.matches(CAN) && e.tabIndex >= 0 && !e.matches(":disabled") && !e.closest("[hidden]") && (!e.closest("details:not([open])") || e.tagName === "SUMMARY");
const firstIn = (node: Node | null) => (node instanceof HTMLElement && node.isConnected ? [node, ...node.querySelectorAll<HTMLElement>(CAN)].find(usable) : undefined);

export function keepFocus(main: HTMLElement) {
  let last: Node | null = null;
  main.addEventListener("focusin", (event) => { last = event.target as Node; });
  main.addEventListener("focusout", (event) => { if (event.relatedTarget) last = null; });
  new MutationObserver((changes) => {
    const gone = last && !last.isConnected && changes.find((c) => [...c.removedNodes].some((node) => node.contains(last)));
    if (!gone) return;
    last = null;
    if (document.activeElement !== document.body) return;
    let to = firstIn(gone.nextSibling) ?? firstIn(gone.previousSibling);
    for (let at: Node | null = gone.target; !to && at && main.contains(at); at = at.parentNode) to = firstIn(at);
    to?.focus({ preventScroll: true });
  }).observe(main, { childList: true, subtree: true });
}
