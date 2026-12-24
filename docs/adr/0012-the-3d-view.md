# 0012: The 3D view loads only when a visitor asks

Status: accepted, 2026-12-23

## Context

39 product colours have a 3D model. The viewer, `<model-viewer>` 4.4.0, is about 1 MB. Most visitors never open it. The site has a strict security policy (`vercel.json`).

## Decision

The product page loads the viewer and the model only when the visitor presses '3D' (`web/src/product/ModelView.vue`). The viewer draws measuring rods for width, depth and height on the model. It offers 'See it in your room' on phones that can do it, at a fixed scale.

The policy allows three things for it:

- `'wasm-unsafe-eval'`, which the engine needs as well.
- `blob:` in `connect-src`.
- One style element of the viewer, by its hash.

## Consequences

- A visitor who does not open the view pays nothing for it.
- The hash belongs to version 4.4.0 of the viewer. Check it with each update.
- `npm run models` accepts a model only when each side is within 6% of the size of the product. A product with more than one size gets no model.
- One model is at most 700 KB, and all models together at most 16 MB.
- A colour without a model has no '3D' button.
