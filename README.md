# Yardstick

A general store on the web that shows every product at its true size, from a ring to a sofa. It is a demo: nothing is sold and nothing is charged.

Live: **https://yardstick-store.vercel.app**

https://github.com/user-attachments/assets/89b8b490-7282-4af0-bff5-1df81c051ca9

Most online stores show a ring and a sofa in pictures of the same size. Yardstick knows the width, depth and height of all 330 products and uses them on every page: a colour that stands for length, lists where everything is drawn at one scale, a view next to a person or a door, and a planner that finds what fits a gap in your room.

## Features

Version 1.0.0 is released.

| Part | What a shopper can do there |
|---|---|
| Find | Search that reads limits such as `lamp under $60` or `desk max 120 cm wide`, corrects typing mistakes and suggests while you type. Filters with live counts, kept in the address. Lists as photos or at one scale. |
| Choose | Colours, sizes, stock, delivery dates, reviews, size guides and a comparison of up to four products. A view next to a person, a door or a phone, the real size on your own screen, and 3D for 26 products. |
| Measure | `Will it fit?` takes the size of a free space, lists what fits, and draws it to scale. Centimetres or inches. |
| Buy | A cart with undo, promo codes, delivery choices and items saved for later. Checkout as a guest or with an account, then order tracking, cancel, return and buy again. There is no card field. |
| Run the store | A manager page to pack and ship orders, change stock and prices, and see sales and products that run low. Sign in as `admin` with the password `password123`. |

| | |
|---|---|
| ![Home page: products from a ring to a sofa on one floor line at one scale](docs/media/home.jpg) | ![A list of lamps drawn at one scale](docs/media/scale.jpg) |
| ![A product page: an armchair next to a person](docs/media/product.jpg) | ![The space planner: a chest of drawers and a lamp in a 120 cm gap](docs/media/fit.jpg) |
| ![The checkout](docs/media/checkout.jpg) | ![The store manager](docs/media/manager.jpg) |

## How it works

```mermaid
flowchart LR
  C[catalog: one JSON file for each product] --> B[build]
  R[engine in Rust] --> W[WebAssembly]
  W --> B
  B --> H[finished HTML pages]
  H --> P[page in the browser]
  W --> K[Web Worker]
  P <--> K
  K --> S[(saved on the device)]
```

Search, filters, cart, prices, orders and stock are decided by one engine, written by hand in Rust without a search or store library. It is 259 KB compressed and runs in a Web Worker in the visitor's browser. [docs/engine.md](docs/engine.md) explains it.

There is no server. The cart, the orders, the address and the accounts stay in the visitor's browser. The sign-in is there for show and protects nothing; [decision 0014](docs/adr/0014-demo-sign-in.md) has the details.

The build runs the same Vue pages and the same engine in Node and writes 416 HTML files, so each page has its text, prices and photos before any script runs.

A product is one JSON file with real photos. `npm run new:product` adds one without any code.

## Numbers

Measured on 25 December 2026. [docs/metrics.md](docs/metrics.md) has all of them, with the values of the version before and the targets that were missed.

| | |
|---|---|
| Lighthouse on a phone, home and product page | 99 and 100 of 100 |
| Largest paint on a slow line (1.6 Mbit/s, 150 ms) with a slow processor | home 1.2 s, product 1.1 s |
| Filter click to new results, 95th percentile, processor 4 times slower | 46 ms |
| Right product in the first five results of a search | 136 of 136 test questions |
| One page of results from 100,000 products | 1.3 to 1.9 ms |
| Fresh clone to running store | 3.2 s |

## Run it

You need [Node](https://nodejs.org) 24 or newer.

```bash
git clone https://github.com/v1d1tt/DS_Project_Sem3_Ecommerce.git yardstick
cd yardstick
npm start
```

This installs the packages and opens the store at http://localhost:5173. Changes to pages, styles and products show at once. The built engine is part of the repository, so you need [Rust](https://rustup.rs) only to change the engine itself.

| Command | What it does |
|---|---|
| `npm run new:product` | Asks a few questions, cuts out the photo and adds a product |
| `npm run check` | All checks at the same time: catalogue, format, lint, types, unit tests and engine tests |
| `npm run e2e` | Browser tests against the built site, with the real security headers |
| `npm run build` | Builds the site into `dist/` |
| `npm run metrics` | Measures the numbers above |

While the store runs in development, `/workbench` shows each component in each of its states. [CONTRIBUTING.md](CONTRIBUTING.md) has the rest.

## Layout

| Path | What is there |
|---|---|
| `catalog/` | Products, departments, synonyms and the settings of the store |
| `engine/` | The store engine in Rust, with no browser code |
| `engine-wasm/` | The thin layer between the engine and JavaScript |
| `web/` | Pages and components in Vue, styles in plain CSS |
| `scripts/` | Catalogue, photo, 3D, build and measuring scripts |
| `docs/` | [Plan](docs/PRD.md), [decisions](docs/adr), [notes for each step](docs/learning), [state machines](docs/state-machines.md), [security](docs/security/browser.md) |

## Quality

- 86 engine tests. With random input, each part that stores or finds data must give the same answers as a simple version of itself. Damaged saved data is tested too.
- 546 unit tests and 154 browser tests, with checks for accessibility, keyboard use, touch sizes and narrow screens.
- A strict content security policy without inline scripts. [docs/security/browser.md](docs/security/browser.md) lists the threats and the answers.
- GitHub Actions runs everything on each pull request, and `main` accepts only a green result. Small dependency updates merge by themselves when all checks pass.

## Stack

Rust, wasm-bindgen, Vue 3, Vue Router, Vite, TypeScript, plain CSS, Vitest, Playwright, GitHub Actions, Vercel. The reasons are in [docs/PRD.md](docs/PRD.md).

## Credits and license

Code: Apache License 2.0, see [LICENSE](LICENSE). Copyright 2026 Vidit Arora.

Photos and 3D models come from the [Amazon Berkeley Objects](https://amazon-berkeley-objects.s3.amazonaws.com/index.html) dataset under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They are cut out, made smaller and put in other formats; [catalog/CREDITS.md](catalog/CREDITS.md) has the details. Names, makers, prices, texts and reviews are made up for this demo. The typeface is National Park under the SIL Open Font License.

The repository began as a data structures project in C++ in the third semester, made with a classmate. That version is kept at the tag [`v0-cpp`](../../tree/v0-cpp) and is not part of this license.
