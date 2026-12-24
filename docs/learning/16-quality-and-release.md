# Slice 16: quality and release

## What the visitor gets

Pages that show fast on a slow line, are built for keyboard and screen reader use, and keep to strict browser rules. Search engines and shopping assistants can read the store.

## How it flows

The example is one change on a pull request. `.github/workflows/ci.yml` runs these steps under the name 'Lint and test':

1. `npm run engine -- --check`: the built engine matches the Rust code.
2. `cargo fmt`, `cargo clippy` with warnings as errors, and `cargo test`.
3. The engine build and the store build.
4. `npm run lint` and `npm test`.
5. `npm audit` and `cargo audit`.
6. Playwright tests in `e2e/` against the production build (`playwright.config.ts`).

Tests in layers. Property tests in Rust compare each structure with a simple reference (`engine/tests/browse.rs`, `engine/tests/shop.rs`, `engine/tests/fuzz.rs`). Unit tests in vitest check rules of the pages, such as `web/src/manager/boxes.test.ts`. Browser tests check the built store.

Security. `vercel.json` sets the Content Security Policy: scripts and files only from the store itself, no `object-src`, no forms that send data, no framing. It also sets HSTS, `nosniff` and a referrer policy. `scripts/site/hosting.ts` makes the local preview send the same headers.

Search engines and assistants. `scripts/site/build.ts` writes 415 finished pages, a sitemap, `robots.txt` and `llms.txt`. `web/src/shop/assistant.ts` offers four tools: `search_products`, `read_product`, `add_to_cart` and `read_cart`. None places an order.

What is measured:

| Measure | Result on 24 December 2026 |
| --- | --- |
| Lighthouse 13.9.1, mobile: performance, home, product, search | 98, 99, 100 |
| Accessibility check with axe, at 390 and 1440 px | No failure in 63 page states |
| Sideways scroll, 19 pages at 8 widths from 320 to 1920 px | None |
| Largest paint on a slow line (1.6 Mbit/s, 150 ms, 4x slower CPU) | Home 4.0 to 1.1 s, filter address 5.1 to 1.2 s |

## Why this way

| Choice | Other options | Reason |
| --- | --- | --- |
| Property tests with proptest 1.12.0 | Only examples | Random input finds cases that nobody thinks of |
| @axe-core/playwright 4.14.1 | Manual checks only | A tool finds the same faults each time it runs |
| A real slow line through a test proxy | A simulated line in a report | The simulation missed a slow case |
| A strict policy without inline styles | `unsafe-inline` | An injected style or script does not run |
| Pinned versions, lock files and Dependabot | Free version ranges | Each update is a pull request that CI checks |

## What went wrong

- A speed test with a simulated line gave 94 points, while a real slow line needed 5.1 s for a filter address. Photos of the wrong list were loading.
- A filter address showed the unfiltered list for a moment. Such parts now stay hidden until the right list is there.
- The shop menu stood open in finished pages, because the policy blocked the inline style of `v-show`. The `hidden` attribute fixed it.
- Small links had a touch area under 24 px. Touch screens now get a larger invisible area.
- Making 330 link pictures took 16 s. With raw pixels between the steps it takes 2 s.

## Interview questions

**What does a Content Security Policy protect here?**
If someone gets markup into the page, the browser still refuses scripts from other places and inline scripts. There is no server and no login, so the main risk is a bad script that reads the saved address.

**Why can a high Lighthouse score be wrong?**
The score comes from a model of a slow line, and one run of one page. It did not show that photos of another list were loading. Measuring through a real throttled connection did.

**Which tests would you add first?**
Page tests for the cart, the checkout and the filters in a real browser. The Rust rules are well covered, and the Vue pages have less.

**How do you roll back a bad release?**
The host keeps earlier builds, so the last good one can be made current again. The visitor's saved state has a version number. A change of its shape needs a reader for the old shape, or visitors start fresh.
