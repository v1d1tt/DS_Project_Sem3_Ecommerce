# Browser threat table

Trie & True has no server, no accounts and no payments, so the usual endpoint table does not apply. The attack surface is the browser: text and numbers from the URL, the visitor's own saved event log in IndexedDB, the messages between the page and the engine worker, the static headers, and the supply chain that builds the site.

Last full review: 2026-12-16. Findings from that review are GitHub issues #21 to #28 (label `finding`).

## Threats and how they are handled

| Threat | What an attacker tries | Defence | Evidence |
| --- | --- | --- | --- |
| Script injection (XSS) | Markup in the search box, the URL or a tampered log | All text renders through Vue `{{ }}`. No `v-html`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval` or `new Function` in `web/src`. Cover titles in SVG are text nodes. | `grep` over `web/src`; e2e test "markup in the query stays text" in `e2e/search.spec.ts` |
| Injected script running anyway | A script tag that slips past the templates | CSP: `script-src 'self' 'wasm-unsafe-eval'`, no `unsafe-inline`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`, `form-action 'none'`. The built `index.html` has one external module script and no inline code. | `vercel.json`; `vite preview` serves the same headers, so every e2e run happens under the real CSP |
| Links built from input | `javascript:` or off-site URLs | The only built link is `/book/<id>`, and the id comes from the bundled catalog. | `RouterLink` uses in `web/src` |
| Hostile URL values | `?sort=drop`, `?min=-1e308`, a 10 kB query, an unknown book id | `sort` is checked against a list in the page and again by `Sort::parse` in the engine. `min`/`max` must be 1 to 5 digits, then the engine clamps them (tested with `i64::MIN` and `i64::MAX`). The query is cut to 64 characters and 6 terms. An unknown book id shows the not-found page. | `web/src/shop/browse.ts`; `engine/src/browse.rs` and `search.rs` tests; e2e "a hostile URL falls back to the defaults" in `e2e/price-tree.spec.ts` |
| Tampered saved log | Negative or huge quantities, unknown books, wrong versions, junk entries | The engine checks every event: known book, quantity 1 to 99, at most 50 cart lines, at most 500 waiting orders, 1 to 20 simulated shoppers, event version. A bad event is skipped. See #21 and #22 for the remaining hardening. | `engine/src/session.rs` tests |
| Price tampering | Edit a price in the log or the page | Events carry no prices. The engine reads every price from the bundled catalog when it builds the cart and the orders. | `Session::draft` and `view()` in `engine/src/session.rs` |
| Overflow | Totals past `u32::MAX` | The largest possible cart is 6,000 cents x 99 x 50 lines = 29.7 million cents. Step counters are `u64` and saturate. | Limits in `engine/src/session.rs` |
| Engine crash from input | A panic in the wasm engine | No `unwrap`, `expect` or unchecked indexing on outside data. The one `expect` is on the bundled catalog, which a unit test parses. | Review of `engine/src`; `catalog.rs` tests |
| Mixed-up worker replies | A slow reply answering a newer request | Every request has an id and a timeout; late replies are dropped. | `web/src/engine/client.test.ts` (out-of-order replies) |
| Third-party requests | Tracking, a font CDN, a compromised script host | Fonts are self-hosted with `@fontsource`. `connect-src 'self'` blocks any other host. | `vercel.json`; `web/src/main.ts` |
| Framing and sniffing | Clickjacking, MIME confusion | `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS for two years with subdomains. | `vercel.json`; `curl -I` on the live site |

## Supply chain

| Risk | Defence | Evidence |
| --- | --- | --- |
| A changed dependency | Exact npm versions with a lockfile and `npm ci`; `Cargo.lock` committed; Rust toolchain pinned to 1.100.1; wasm-bindgen pinned to `=0.2.130`, and the build checks the version. | `package.json`, `Cargo.lock`, `rust-toolchain.toml`, `scripts/build-wasm.mjs` |
| Known vulnerabilities | `npm audit` and `cargo audit` run in CI on every push and pull request. | `.github/workflows/ci.yml` |
| A changed GitHub Action | Every action is pinned to a commit SHA. CI has `permissions: contents: read`. | `.github/workflows/` |
| Dependabot auto-merge | Runs on `pull_request` (not `pull_request_target`), only for `dependabot[bot]`, patch and minor only, and only after the required check passes. Majors wait for the owner. See #26 for the tightening. | `.github/workflows/dependabot-auto-merge.yml` |
| Leaked secrets | The site needs none. A scan of the tree and the whole git history for tokens, private keys and `.env` files found nothing; `.env*` is in `.gitignore`. | Scan run on 2026-12-16 |

## Not in scope

- Accounts, sign-in, payments and personal data: the shop has none. Checkout asks only for Standard or Express shipping.
- Denial of service against the host: the site is static files on Vercel.
- A visitor attacking their own browser storage: the worst result is their own broken session, which #21 makes recoverable.
