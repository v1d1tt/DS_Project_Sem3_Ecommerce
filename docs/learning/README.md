# Learning notes
One note for each slice of the store. Each note says what the visitor gets, how the data flows through the files, why the choice was made, what went wrong, and what an interviewer can ask.

## Order

1. Read `docs/PRD.md` and `docs/engine.md` first.
2. Read the notes from 08 to 17. Start with `08-general-store.md`, because the other notes use its words.
3. Keep the named files open while you read.

## One click on 'Add to cart', through all layers

1. A button in `web/src/parts/ProductCard.vue` calls `act` in `web/src/shop/say.ts`.
2. `apply` in `web/src/shop/store.ts` takes a lock and reads what other tabs saved.
3. The client in `web/src/engine/client.ts` sends a typed message to the worker.
4. `web/src/engine/worker.ts` calls `apply` on the bridge in `engine-wasm/src/lib.rs`.
5. `Engine::apply` in `engine/src/shop.rs` checks the event and changes the state.
6. The new shop state goes back to the page, and Vue draws it again.
7. The page saves the text from `save` in IndexedDB and tells the other tabs.

The notes of version 0.1.0 (the bookshop) are at https://github.com/v1d1tt/DS_Project_Sem3_Ecommerce/tree/v0.1.0/docs/learning
