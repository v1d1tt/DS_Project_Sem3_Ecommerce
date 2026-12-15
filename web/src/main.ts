import "@fontsource-variable/source-serif-4";
import "@fontsource-variable/jetbrains-mono";
import "./styles/base.css";
import { createApp } from "vue";
import App from "./App.vue";
import { router } from "./router";
import { startSession } from "./shop/session";

createApp(App).use(router).mount("#app");
void startSession().catch(() => {}); // pages show their own failure state and retry
