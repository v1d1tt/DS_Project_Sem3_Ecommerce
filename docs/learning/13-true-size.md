# Slice 13: true size

## What the visitor gets

Products drawn at one scale, so a small thing looks small. A planner that says what goes into a free space. A product next to a coin, a person or a door, at its real size on the screen, or in 3D and in the visitor's room.

## How it flows

The example is the Edgeware low armchair, 86.4 cm wide.

1. The product file gives the size in cm. A build step needs one more number: how wide the photo is in real life.
2. `scripts/catalog/scale.ts` `shownWidth` takes `photoWidth` from the product file when it is there. The chair has none, so the code compares the shape of the cut-out with pairs of its sides. Width and height fit best, so the photo shows 86.4 cm.
3. `pictureWidth` adds the empty edge of the picture. The result is 866 mm, stored with the photo.
4. `web/src/shop/shelf.ts` `shown` and `scaleFor` turn mm into pixels, with one scale for all products in a row. `web/src/list/ScaleView.vue` uses them for a list.
5. `web/src/product/Stage.vue` draws rods along the sides that the photo shows truly (`shownSides`).

The planner. Open `/fit?fits=2000x900x1200&with=102012` (sizes in mm). The loader in `web/src/router.ts` takes the widths of the picked things off the space, so 1136 mm stay. It asks the engine for all products that fit, largest first: 265 go in next to the chair. `engine/src/index.rs` `fits` allows a turn by 90 degrees, except for things that hang on a wall.

Next to something. `web/src/product/NextTo.vue` draws the product beside a shape from `web/src/product/things.ts`. The person has the visitor's own height.

Real size, for products up to 45 cm. A browser does not know how large its screen is. `web/src/product/LifeSize.vue` shows the outline of a bank card with a slider. Every bank card is 85.6 mm wide, so the match gives the dots per mm.

3D. `web/src/product/ModelView.vue` loads the viewer library only when the view opens. It draws three rods along the box of the model. 'See it in your room' starts AR with a fixed scale. `scripts/models/build.ts` rejects a model if a side differs more than 6% from the catalogue. It keeps each file under 700 KB. There are 39 models of 26 products; the chair has none.

## Why this way

| Choice | Other options | Reason |
| --- | --- | --- |
| Photo width from size and photo shape, or set by hand | Measure all photos by hand | Only the hard photos need `photoWidth` |
| Calibrate with a bank card | Trust CSS `mm` | CSS units do not match real length on most screens |
| `@google/model-viewer` 4.4.0 | An own viewer on three.js | It handles camera, touch and AR |
| glTF Transform 4.5.1 with meshoptimizer 1.3.0 | Ship the source files | Sources can be 100 MB |
| The planner checks boxes | A room drawing | Three numbers are quick to type |

## What went wrong

- About 13 products had wrong sizes. Drawing all products at one scale showed them, and they were corrected.
- The viewer needed changes to the security policy: one style hash and `blob:` fetches. The hash belongs to version 4.4.0 and must be checked at each update.
- The source 3D files were up to 100 MB. The script now brings them to 100 to 700 KB.

## The structure behind it

- Size filters (`engine/src/index.rs`): for width, depth and height the engine keeps a balanced tree. A range costs O(log n + k) and gives a set of bits. Sets are joined with AND and OR, 64 products at a time.
- For a turn, the engine also asks with width and depth swapped, then removes the things that cannot turn.
- `engine/tests/browse.rs` compares each listing with a plain filter and sort over all products.

## Interview questions

**How do you know the true size of a photo?**
The catalogue has the size of the product. The build finds which two sides match the shape of the cut-out. If no pair matches, for example a folded blanket, the photo gets no scale unless the file gives one.

**Where can the scale be wrong?**
A photo from an angle mixes width and depth, and a wrong size in the source data gives a wrong drawing. The check was to draw all products at one scale and look, not to measure them.

**What does the planner not know?**
It checks three lengths of a box. It does not know if a thing stands on the floor, so a chandelier can show for a floor space. It also does not check a door or stairs on the way in.

**Is one fit rule used everywhere?**
The engine answers for lists, and `web/src/product/facts.ts` `fitIn` answers on the product page, where no engine is needed. Which things may turn stands in one place: a category with `hangs` in `catalog/departments.json`. A test in `web/src/engine/engine.test.ts` compares the two for all products in seven spaces.
