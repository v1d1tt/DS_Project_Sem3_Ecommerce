<script setup lang="ts">
// Who made the things that this site stands on. The licence of the photos asks for this page.
import TextPage from "../parts/TextPage.vue";
import { departments, store } from "../shop/catalogue";
const decor = departments.find((d) => d.id === "decor")!;
</script>

<template>
  <TextPage :rod="decor.rod" title="Credits" line="Who made the photos, the 3D models, the letters and the tools." :row="decor.row">
    <section class="prose">
      <h2>Photos, 3D models and measurements</h2>
      <p>The product photos, 3D models and measurements come from the <a href="https://amazon-berkeley-objects.s3.amazonaws.com/index.html">Amazon Berkeley Objects</a> data set. Its licence is <a href="https://creativecommons.org/licenses/by/4.0/">Creative Commons Attribution 4.0</a>.</p>
      <ul>
        <li>Data, images and 3D models: Amazon.com.</li>
        <li>Data set, archives and benchmarks: Matthieu Guillaumin, Thomas Dideriksen, Kenan Deng and Himanshu Arora (Amazon.com), Jasmine Collins and Jitendra Malik (UC Berkeley).</li>
      </ul>
      <p>We changed them: we cut out the backgrounds, cropped and resized the photos, made the 3D models smaller, rounded some measurements and corrected others. Some brand marks in the photos are painted over. Amazon and UC Berkeley have no part in {{ store.name }} and do not endorse it.</p>
    </section>
    <section class="prose">
      <h2>Names, texts and prices</h2>
      <p>The names of products and makers, the descriptions, prices, stock, reviews and sample orders are made up for this demonstration. They say nothing about a real product or a real person.</p>
    </section>
    <section class="prose">
      <h2>Typeface</h2>
      <p>The typeface is National Park by the <a href="https://github.com/benhoepner/National-Park">National Park Project Authors</a>, under the SIL Open Font License 1.1. It is modelled on the routed wooden signs of US national parks.</p>
    </section>
    <section class="prose">
      <h2>Tools</h2>
      <ul>
        <li><a href="https://vuejs.org">Vue</a>, Vue Router, Vite and idb-keyval for the pages</li>
        <li><a href="https://www.rust-lang.org">Rust</a> and wasm-bindgen for search, filters and the cart</li>
        <li><a href="https://modelviewer.dev">model-viewer</a> for products in 3D</li>
      </ul>
      <p>The <a href="https://github.com/v1d1tt/DS_Project_Sem3_Ecommerce">code of this site</a> is open under the Apache License 2.0.</p>
    </section>
  </TextPage>
</template>
