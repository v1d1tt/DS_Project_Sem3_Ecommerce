# 0007: Every page is rendered at build time

Status: accepted, 2026-12-23

## Context

Version 0.1.0 sent an empty page and drew everything in the browser. Search engines, link previews, screen readers on slow phones and shopping assistants saw nothing until the script had run. There is no server (ADR 0001).

## Decision

The build renders every public page to HTML with the same Vue components and the same engine: home, departments, categories, products, help pages. The page data sits in the HTML as a JSON block, so the browser takes over without a second request. Pages that hold visitor data (cart, checkout, orders, account) are sent as a shell and filled in the browser.

Written as a small script on top of Vite instead of a framework: about 400 pages, one template, no server runtime.

## Consequences

- The text and the main photo are there before any script runs.
- A component must not read `window` while it renders. A test renders every route in Node.
- The build is longer. It is measured in `docs/metrics.md`.
