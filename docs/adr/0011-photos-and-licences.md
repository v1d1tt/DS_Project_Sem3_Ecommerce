# 0011: Photos come from Amazon Berkeley Objects, and the rest is made up

Status: accepted, 2026-12-23

## Context

A store that shows true size needs photos of products with known sizes, and 3D models of some of the same products. The one open data set that was found with both is Amazon Berkeley Objects. Its licence is CC BY 4.0, which asks for credit and for a note of the changes.

## Decision

Use that data set for photos, 3D models and measures. Change the files: cut the product out of its white ground (`scripts/photos/cutout.py`), make the photos smaller as AVIF, and make the models smaller (`scripts/models/build.ts`).

Make up everything else: maker names, product names, texts, prices, stock, ratings, reviews and orders. Product pages mark the reviews as samples.

Give the credit on the `/credits` page and in [the credits file](../../catalog/CREDITS.md). Keep both the same. The typeface is National Park, under the SIL Open Font License 1.1.

## Consequences

- The photos and models are in git, so a build needs no download.
- A cut is not always right. About 45 half-transparent cutouts needed a fix.
- The sizes of the data set are not always right. Each product was drawn at one scale next to others and checked by eye. About 13 wrong sizes were corrected.
- A product whose size did not come from the size fields of the source has `sizeFrom` in its file. The page says so when the size came from the photo.
