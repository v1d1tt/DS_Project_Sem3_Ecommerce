# Browser security

Status on 2026-12-25.

## What we protect

There is no server. Three things need protection:

1. The data of the visitor in their browser: cart, saved items, orders, reviews, name and address, and the demo accounts.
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
| `form-action 'self'` | A form can only open a page of this site. The search works before the scripts are there. The buttons of the order form and of the sign-in are off until the scripts run, so an address or a password never gets into a link |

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
| localStorage | `yardstick:accounts` | For each demo account: the user name, a random salt, a code made from the password, and the numbers of its orders |
| localStorage | `yardstick:account`, `manager` | Who is signed in |
| localStorage | `yardstick:units`, `space`, `screen`, `height` | Units, the free space, the screen size and the height of the visitor |

The store sets no cookie. On `/account` the visitor can download it as `yardstick-data.json`, or delete all of it. The file names the account that is signed in, without the code of its password. `/privacy` says what is kept and why.

## The demo sign-in

The sign-in is for show and protects nothing ([decision 0014](../adr/0014-demo-sign-in.md)). Anyone who can use the browser can read or change what it keeps. Only the password needs care, because many people use one password in several places.

- The browser never keeps the password. It keeps a code made with PBKDF2, SHA-256, 600,000 rounds and a random salt for each account. The number of rounds follows the [advice of OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
- The page asks for a password that is used nowhere else.
- A new password needs 8 characters or more, and has no other rule.
- The login of the manager stands neither on the page nor as text in the code. The code holds what the same PBKDF2 makes of both words, and a wrong login gets one error for both. This keeps visitors out, but not a person who knows the tools of the browser. Behind it is only a demo store in that browser.

## Text from outside

- **The address.** A value that makes no sense is ignored. Search text is cut at 120 characters, and the engine reads at most 300 bytes and 16 words. A product address may hold only small letters, digits and hyphens.
- **Reviews and checkout.** The page and the engine limit the length. The engine also checks the stars, one review for each product, the address fields and the shape of the email address.
- **Saved state.** It can be old, damaged or changed by hand. The engine checks all of it, drops what it cannot use and limits quantities and prices (`engine/src/save.rs`). It reads an order only when its steps and sums fit.
- **Assistants in the browser.** They get four tools. The same engine checks each call, and no tool places an order.
- **On the page.** Vue escapes all text that it puts into the page. A search of `web/src`, `web/public` and `scripts` for `v-html`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval(`, `new Function`, `document.write` and `DOMParser` found nothing. The build escapes the text that goes into the head of a page.

## The supply chain

- The npm packages have exact versions in `package.json`, and `package-lock.json` is in git. The host installs with `npm ci`.
- `Cargo.lock` holds the exact version of each Rust package. `rust-toolchain.toml` holds the version of Rust.
- `scripts/engine/install.sh` downloads wasm-bindgen 0.2.130 and checks its SHA-256. It knows two systems: Linux x86_64 and macOS on Apple silicon.
- CI reads the repository only. Each action is pinned to a commit. The checkout keeps no token on the disk. It runs `npm audit` and `cargo audit`.
- Dependabot asks for updates each week. Small npm and Rust updates merge when CI passes. Large ones and updates of actions wait for the owner.
- The built engine is in git ([decision 0010](../adr/0010-prebuilt-engine.md)).

## What is not covered

- CI tests the built engine in git, and checks its fingerprint against the code. It does not compare the file byte by byte with a new build.
- The engine sets no limit on the number of orders, so none on the size of the saved state. This affects only the browser of the visitor.
- The data is not encrypted. Anyone who can use this browser can read it, and so can an extension with access to the site.
- Nothing limits how often a person can try a password. They could remove such a limit in their own browser.
- The host sees the internet address of a visitor and the files the browser asks for.
- The tools that make photos run on the computer of a developer. Only `rembg` has a fixed version there, and the originals have no checksum.
