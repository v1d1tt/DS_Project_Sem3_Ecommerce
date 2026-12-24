# Audit of the semester-3 version (tag `v0-cpp`)

> Note, 2026-12-24: this page describes the semester-3 C++ version only.
> The store was rewritten, and Yardstick replaced the 0.1.0 bookshop. See the [plan](PRD.md).

Date: 2026-12-16. Code read at commit `471cafb`.

## What it was

A C++11 web server (`backend/main.cpp`, 439 lines, cpp-httplib + nlohmann/json single headers) and a vanilla HTML/CSS/JS page (`public/`). Six products, a cart, checkout into a FIFO queue, an admin "process next order" button that moves orders to a stack, and text reviews.

## What works

- Builds with `g++ -std=c++11 -pthread` and serves on port 8080.
- The data-structure idea is clear: `unordered_map` for lookup by id, `multimap` for price order, `queue` for orders, `stack` for processed history. `EXPLANATION.md` explains them well.
- One global `std::mutex` guards all state, so there are no data races.

## What is broken or risky

| Area | Finding |
|---|---|
| Security | Plain-text passwords committed in `backend/auth.json` (`admin` / `password123`) and `backend/users.csv`. New sign-ups are appended in plain text. |
| Security | Session tokens are kept in memory and never expire. No rate limit on sign-in. |
| Security | Review text is shown with `innerHTML` in `public/app.js`, so a review can run a script (stored XSS). |
| Correctness | The client sends prices and totals; the server trusts parts of the request. Quantities are not range-checked (negative quantities possible). |
| Data structures | Every structure is the C++ standard library one. The project says it "demonstrates data structures" but implements none of them. |
| Persistence | Orders, carts and reviews live only in memory and are lost on restart. |
| Data | Six product photos in `public/images/` with no source or license recorded. |
| DX | No tests, no CI, no lint, no `.gitignore`. Two vendored headers make up 48,000 of the 49,000 lines. |
| README | Claims "end-to-end", but nothing is deployed and the steps work only from the repo root. |
| History | Commits by two authors (the owner and Nikhil Nath Jha). No license file. |

## Old deployments

None found. No host, webhook or GitHub app is connected to the repo. Nothing to retire.

## Decision

Rewrite. Keep the idea (an online store where each feature is powered by a data structure) and make the data structures real: written by hand in Rust, tested against the standard library, and visible in the UI. The old version stays reachable at the tag `v0-cpp`.
