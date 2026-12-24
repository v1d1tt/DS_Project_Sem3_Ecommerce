# 0007: Every page is rendered at build time

Status: accepted, 2026-12-23. Text updated on 2026-12-24.

## Context

Version 0.1.0 sent an empty page and drew everything in the browser. Search engines, link previews, slow phones and shopping assistants saw nothing until the script ran. There is no server (ADR 0001).

## Decision

The build renders 415 addresses to finished HTML with the same Vue components and the same engine. A small script on top of Vite does it (`scripts/site/build.ts`, `web/src/prerender.ts`), not Nuxt or Astro. The page data sits in the HTML as a JSON block, so the browser takes over with no second request.

The data of a visitor is not in that HTML. Cart, orders and account pages wait until the engine has read it. Only `/orders/:number` gets an empty shell, because only that browser knows the number.

The finished HTML cannot know the query of an address such as `/search?q=lamp`. `web/public/early.js` hides the parts marked `data-asks` before the first paint, starts the engine and lets the browser build the page anew. After 8 seconds the hidden parts show anyway, for a visitor whose scripts did not load.

Finished HTML has no inline style, because the security policy blocks it. Components use classes (`.rod-n`, `.len-n`), SVG attributes and `hidden`, not `v-show`.

## Consequences

- The text and the main photo are there before any script runs.
- A component must not read `window` while it renders. The build renders each address in Node and fails if one does.
- On a slow line (1.6 Mbit/s, 150 ms delay, processor four times slower) the largest paint is: home 1.1 s (before the speed work 4.0 s), a filter address 1.2 s (before 5.1 s), a product 1.1 s, 'will it fit' 1.0 s, cart 3.2 s.
- What helped: few larger script files, the engine started by `early.js`, tiny photos, and one photo of the home picture in the HTML.
- A build takes 4.2 s. It also writes the sitemap, the files for assistants and 330 pictures for links.
- Compressed with brotli: engine 219 KB, catalogue 81 KB, Vue 40 KB, font 38 KB, store code 19 KB, styles 18 KB.
