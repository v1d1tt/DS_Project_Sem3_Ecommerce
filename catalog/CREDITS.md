# Credits

The `/credits` page of the site says the same. Change both together: [CreditsPage.vue](../web/src/pages/CreditsPage.vue).

## Photos, 3D models and measures

The product photos, the 3D models and the measures come from the [Amazon Berkeley Objects](https://amazon-berkeley-objects.s3.amazonaws.com/index.html) data set. Its licence is [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/).

- Data, images and 3D models: Amazon.com.
- Data set, archives and benchmarks: Matthieu Guillaumin, Thomas Dideriksen, Kenan Deng and Himanshu Arora (Amazon.com), Jasmine Collins and Jitendra Malik (UC Berkeley).

We changed them. We cut out the backgrounds, cropped and resized the photos, made the 3D models smaller, rounded some measures and corrected others. Some brand marks in the photos are painted over. Amazon and UC Berkeley have no part in Yardstick and do not recommend it.

These changed files are in `web/public/photos/` and `web/public/models/`, and `web/public/share.jpg` and the pictures for links are made from them. The licence of the data set applies to them, not the licence of the code. A product file names the source of each photo (`source`) and of a 3D model (`model`).

## Names, texts and prices

The names of products and makers, the descriptions, prices, stock, reviews and sample orders are made up for this demonstration. They say nothing about a real product or a real person.

## Letters

The typeface is National Park by the [National Park Project Authors](https://github.com/benhoepner/National-Park), under the SIL Open Font License 1.1. The site gets the file from the package `@fontsource-variable/national-park`.

## Icons

The icons are drawn for this store, in [icons.ts](../web/src/parts/icons.ts). No icon set from others is used.

## Tools

- [Vue](https://vuejs.org), Vue Router, Vite and idb-keyval for the pages
- [Rust](https://www.rust-lang.org) and wasm-bindgen for search, filters and the cart
- [model-viewer](https://modelviewer.dev) for products in 3D

The [code of this site](https://github.com/v1d1tt/DS_Project_Sem3_Ecommerce) is open under the Apache License 2.0.
