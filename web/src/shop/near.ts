// True from the moment an element comes near the screen, and only on a wide enough screen.
// For pictures that the browser cannot load late by itself, such as images inside an SVG.
import { onBeforeUnmount, onMounted, ref, type Ref } from "vue";

export function useNear(element: Ref<HTMLElement | undefined>, wide = "all"): Ref<boolean> {
  const near = ref(false);
  let watcher: IntersectionObserver | undefined;
  onMounted(() => {
    watcher = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting) || !matchMedia(wide).matches) return;
      near.value = true;
      watcher!.disconnect();
    }, { rootMargin: "600px 0px" });
    watcher.observe(element.value!);
  });
  onBeforeUnmount(() => watcher?.disconnect());
  return near;
}
