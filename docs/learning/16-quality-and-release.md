# Slice 16: quality and release

## What the visitor gets

Pages that show fast on a slow line, are built for keyboard and screen reader use, and keep to strict browser rules. Search engines and shopping assistants can read the store.

## How it flows

The example is one change on a pull request. `.github/workflows/ci.yml` starts these jobs at the same time:

1. Engine: `cargo fmt`, `cargo clippy` with warnings as errors, and `cargo test`.
2. Engine build: `npm run engine` must give the page types that are in the repository. `cargo audit` looks for known faults in packages.
3. Web: the catalogue, both type checks, the linter, the unit tests, `npm audit`, and a check that the built engine belongs to the Rust code.
4. Browser tests in four parts. Each part builds the store and runs its share of `e2e/` against it (`playwright.config.ts`).

The job 'Lint and test' passes when all of them have passed, and `main` requires that one. A run by hand can also use Firefox and WebKit: `gh workflow run ci.yml --ref <branch> -f browsers=all`.

Tests in layers. Property tests in Rust compare each structure with a simple reference (`engine/tests/browse.rs`, `engine/tests/shop.rs`, `engine/tests/fuzz.rs`). Unit tests in vitest check rules of the pages, such as `web/src/manager/boxes.test.ts`. Browser tests check the built store.

Security. `vercel.json` sets the Content Security Policy: scripts and files only from the store itself, no `object-src`, no forms that send data, no framing. It also sets HSTS, `nosniff` and a referrer policy. `scripts/site/hosting.ts` makes the local preview send the same headers.

Search engines and assistants. `scripts/site/build.ts` writes 415 finished pages, a sitemap, `robots.txt` and `llms.txt`. `web/src/shop/assistant.ts` offers four tools: `search_products`, `read_product`, `add_to_cart` and `read_cart`. None places an order.

What is measured:

| Measure | Result on 25 December 2026 |
| --- | --- |
| Lighthouse 13.9.1, mobile: performance of home, a department with a filter, product, cart | 99, 100, 100, 100 |
| Accessibility check with axe, at 390 and 1440 px | No failure on 27 pages, also with open menus, sheets and messages |
| Sideways scroll, 19 pages at 8 widths from 320 to 1920 px | None |
| Largest paint on a slow line (1.6 Mbit/s, 150 ms, 4x slower CPU), before and after | Home 4.0 to 1.2 s, filter address 5.1 to 1.3 s |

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
- On a phone only the name of a department took a tap, not its photo. A shared style for tap areas had moved the tap layer from the row to the name. A browser test taps on the photo now.
- One slow visit in three saw its largest photo after 3.0 s. The second photo of the opening came last in the queue; now it loads with the page.
- A message got new words, and its test still asked for the old ones. Only Firefox on GitHub found it, because only that browser has no 3D there.
- After the release, one Safari test failed now and then with the same six products each time. A longer wait in the test did not help, because the store was wrong. The home drawing ignored the first size report of the browser, so a window that changed while the page started left the drawing too large and cut off.
- Safari stops the loads of a page when the visitor goes on. The old page then said 'This page didn't load' until the next one came. Such news now waits, and shows only when the page is still there.
- Making 330 link pictures took 16 s. With raw pixels between the steps it takes 2 s.

## Interview questions

**What does a Content Security Policy protect here?**
If someone gets markup into the page, the browser still refuses scripts from other places and inline scripts. There is no server, so the main risk is a bad script that reads the saved address.

**Why can a high Lighthouse score be wrong?**
The score comes from a model of a slow line, and one run of one page. It did not show that photos of another list were loading. Measuring through a real throttled connection did.

**Why so many kinds of tests?**
Each finds other faults. Random input finds wrong answers of the engine. Unit tests hold the rules of single parts. Browser tests follow a shopper through the built store, and the accessibility check runs there, because it needs the finished page with its colours and sizes.
