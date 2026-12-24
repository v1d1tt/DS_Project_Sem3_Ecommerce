# Browser security

Status on 2026-12-24.

## What we protect

There is no server and no account. Three things need protection:

1. The data of the visitor in their browser: cart, saved items, orders, reviews, name and address.
2. The site itself: what it sends and which code runs.
3. The trust of the visitor: nothing is sold or charged, and no page asks for a card ([decision 0013](../adr/0013-no-server-and-no-card-field.md)).

## The policy

`vercel.json` holds the headers. `npm run preview` sends the same ones (`scripts/site/hosting.ts`).

| Line of the content security policy | Reason |
| --- | --- |
| `default-src 'self'` | All files come from this address, unless another line says more |
| `script-src 'self' 'wasm-unsafe-eval'` | Scripts only from files of this site. The second word lets the browser build WebAssembly for the engine and the 3D viewer. It does not allow `eval` |
| `style-src 'self' 'sha256-PXtZ...'` | Style files of this site, and one style element of the 3D viewer. No style attributes in the HTML |
| `img-src 'self'` | Pictures only from this site, and no `data:` addresses |
| `font-src 'self'` | One typeface, from this site |
| `connect-src 'self' blob:` | The catalogue and product data. `blob:` is for the 3D viewer |
| `worker-src 'self'` | The engine runs in a worker from this site |
| `object-src 'none'` | No plug-ins |
| `base-uri 'none'` | No tag can move where the addresses of the page point |
| `frame-ancestors 'none'` | No other site can show the store in a frame |
| `form-action 'none'` | No form sends data anywhere. Scripts handle the forms |

The data blocks in the HTML are JSON, which the browser does not run.

| Header | Reason |
| --- | --- |
| `Cross-Origin-Opener-Policy: same-origin` | A window of another site gets no handle on the store |
| `X-Content-Type-Options: nosniff` | The browser does not guess the type of a file |
| `Referrer-Policy: strict-origin-when-cross-origin` | Another site learns the address of the store, not the page or the search |
| `Permissions-Policy` | Camera, microphone, location and payment are off |
| `Strict-Transport-Security` | The browser uses HTTPS only, for two years, also on subdomains |

## What the browser keeps

| Place | Name | What |
| --- | --- | --- |
| IndexedDB | `yardstick:shop` | Cart, saved items, comparison, products looked at, reviews, orders with name, address and email, and changes of stock and prices |
| localStorage | `yardstick:buyer` | Name, email and address from the checkout |
| localStorage | `yardstick:units`, `space`, `screen`, `height` | Units, the free space, the screen size and the height of the visitor |

The store sets no cookie. On `/account` the visitor can download all of it as `yardstick-data.json`, or delete all of it. `/privacy` says what is kept and why.

## Text from outside

- **The address.** A value that makes no sense is ignored. Search text is cut at 120 characters, and the engine reads at most 300 bytes and 16 words. A product address may hold only small letters, digits and hyphens.
- **Reviews and checkout.** The page limits the length. The engine checks the stars, one review for each product, the address fields and the shape of the email address.
- **Saved state.** It can be old, damaged or changed by hand. The engine checks all of it, drops what it cannot use and limits quantities and prices (`engine/src/save.rs`). It reads an order only when its steps and sums fit.
- **Assistants in the browser.** They get four tools. The same engine checks each call, and no tool places an order.
- **On the page.** Vue escapes all text that it puts into the page. A search of `web/src`, `web/public` and `scripts` for `v-html`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval(`, `new Function`, `document.write` and `DOMParser` found nothing. The build escapes the text that goes into the head of a page.

## The supply chain

- The npm packages have exact versions in `package.json`, and `package-lock.json` is in git. The host installs with `npm ci`.
- `Cargo.lock` holds the exact version of each Rust package. `rust-toolchain.toml` holds the version of Rust.
- `scripts/engine/install.sh` downloads wasm-bindgen 0.2.130 and checks its SHA-256. It knows two systems: Linux x86_64 and macOS on Apple silicon.
- CI reads the repository only. Each action is pinned to a commit. It runs `npm audit` and `cargo audit`.
- Dependabot asks for updates each week. Small npm and Rust updates merge when CI passes. Large ones and updates of actions wait for the owner.
- The built engine is in git ([decision 0010](../adr/0010-prebuilt-engine.md)).

## What is not covered

- CI does not compare the built engine in git with a new build of the code. It builds a new one and tests that. The host ships the file in git.
- 'Delete everything' does not reach the memory of another open tab. That tab can save its old state again with its next change. Close the other tabs first.
- When the browser cannot read the saved state for a moment, the next change can write over it.
- The engine sets no limit on the length of the texts, and no limit on the size of the saved state. This affects only the browser of the visitor.
- The data is not encrypted. Anyone who can use this browser can read it, and so can an extension with access to the site.
- The host sees the internet address of a visitor and the files the browser asks for.
- The tools that make photos run on the computer of a developer. Only `rembg` has a fixed version there, and the originals have no checksum.
