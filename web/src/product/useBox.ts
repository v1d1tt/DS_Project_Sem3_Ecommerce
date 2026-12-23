// The size of an element in pixels, kept up to date. 0 until the page is in the browser.
import { onBeforeUnmount, onMounted, reactive, type Ref } from "vue";

export function useBox(element: Ref<HTMLElement | undefined>) {
  const box = reactive({ w: 0, h: 0 });
  let watcher: ResizeObserver | undefined;
  onMounted(() => {
    watcher = new ResizeObserver(([e]) => { box.w = e!.contentRect.width; box.h = e!.contentRect.height; });
    watcher.observe(element.value!);
  });
  onBeforeUnmount(() => watcher?.disconnect());
  return box;
}
