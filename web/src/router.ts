import { createRouter, createWebHistory } from "vue-router";

const SHOP = "Trie & True";
const HOME_TITLE = `${SHOP}: a bookshop that shows its data structures`;

/** Sets the tab title: "The Odyssey · Trie & True", or the home title with no page name. */
export function setTitle(page?: string) {
  document.title = page ? `${page} · ${SHOP}` : HOME_TITLE;
}

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", name: "shelf", component: () => import("./pages/ShelfPage.vue") },
    // The book page names itself once it knows the book.
    { path: "/book/:id", name: "book", component: () => import("./pages/BookPage.vue"), meta: { title: "Book" } },
    { path: "/desk", name: "desk", component: () => import("./pages/DeskPage.vue"), meta: { title: "Order desk" } },
    { path: "/cart", name: "cart", component: () => import("./pages/CartPage.vue"), meta: { title: "Cart" } },
    { path: "/lab", name: "lab", component: () => import("./pages/LabPage.vue"), meta: { title: "The Lab" } },
    { path: "/:pathMatch(.*)*", name: "not-found", component: () => import("./pages/NotFoundPage.vue"), meta: { title: "Page not found" } },
  ],
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
});

router.afterEach((to) => setTitle(typeof to.meta.title === "string" ? to.meta.title : undefined));
