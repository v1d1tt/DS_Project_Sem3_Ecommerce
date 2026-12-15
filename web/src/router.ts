import { createRouter, createWebHistory } from "vue-router";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", name: "shelf", component: () => import("./pages/ShelfPage.vue") },
    { path: "/book/:id", name: "book", component: () => import("./pages/BookPage.vue") },
    { path: "/desk", name: "desk", component: () => import("./pages/DeskPage.vue") },
    { path: "/cart", name: "cart", component: () => import("./pages/CartPage.vue") },
    { path: "/lab", name: "lab", component: () => import("./pages/LabPage.vue") },
    { path: "/:pathMatch(.*)*", name: "not-found", component: () => import("./pages/NotFoundPage.vue") },
  ],
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
});
