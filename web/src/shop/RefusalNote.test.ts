import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

// Only `startOver` is faked; DESK_FULL is the real one, so a change of the prefix fails here.
const h = vi.hoisted(() => ({ startOver: vi.fn() }));
vi.mock("./session", async (real) => ({ ...(await real<typeof import("./session")>()), startOver: h.startOver }));
vi.mock("../engine/client", () => ({ engine: () => ({ call: vi.fn() }) }));

import RefusalNote from "./RefusalNote.vue";

// The engine's message, as `check_journal_room` in engine/src/session.rs writes it.
const FULL = "the demo desk is full: this browser keeps at most 4000 order steps";

describe("refusal note", () => {
  it("a full order desk shows one plain sentence and Start over, which clears the log and reloads", async () => {
    h.startOver.mockResolvedValue(undefined);
    const note = mount(RefusalNote, { props: { message: FULL } });
    expect(note.text()).toContain("The demo desk is full in this browser, so no more orders can be placed or served.");
    expect(note.text()).not.toContain("4000");
    const button = note.get("button");
    expect(button.text()).toBe("Start over");
    await button.trigger("click");
    await flushPromises();
    expect(h.startOver).toHaveBeenCalledTimes(1);
  });

  it("says so when starting over fails, and the button works again", async () => {
    h.startOver.mockRejectedValueOnce(new Error("storage is blocked"));
    const note = mount(RefusalNote, { props: { message: FULL } });
    await note.get("button").trigger("click");
    await flushPromises();
    expect(note.text()).toContain("Starting over did not work: storage is blocked.");
    expect(note.get("button").attributes("disabled")).toBeUndefined();
  });

  it("any other refusal is shown as the engine wrote it, with no Start over", () => {
    const note = mount(RefusalNote, { props: { message: "your cart is empty" } });
    expect(note.text()).toBe("your cart is empty");
    expect(note.find("button").exists()).toBe(false);
  });
});
