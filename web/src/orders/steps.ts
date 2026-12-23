// The words for the steps of an order, for the shopper and for the store.
import type { Order, Step } from "../engine/types";
import { dayText, dateText } from "../shop/format";

export const WAY: Step[] = ["placed", "packed", "sent", "arriving", "delivered"];
export const STEP_NAMES: Record<Step, string> = {
  placed: "Order placed", packed: "Packed", sent: "On its way", arriving: "Arrives today", delivered: "Delivered",
  cancelled: "Cancelled", "return-asked": "Return started", returned: "Returned",
};
/** What the store does to bring an order to this step. */
export const WORK_NAMES: Record<Step, string> = {
  placed: "Place", packed: "Pack it", sent: "Send it", arriving: "Put it in the van", delivered: "Deliver it",
  cancelled: "Cancel", "return-asked": "Take it back", returned: "Money back",
};

const last = (order: Order, step: Step) => order.steps.findLast((s) => s.step === step)?.at;
export const isOpen = (order: Order) => ["placed", "packed", "sent", "arriving"].includes(order.step);

/** One sentence that says where the order is. */
export function sentenceOf(order: Order): string {
  const [from, to] = order.promise.map(dayText);
  switch (order.step) {
    case "placed": case "packed": case "sent": return from === to ? `Arrives ${from}` : `Arrives ${from} to ${to}`;
    case "arriving": return "Arrives today";
    case "delivered": return `Delivered on ${dateText(last(order, "delivered") ?? order.at)}`;
    case "cancelled": return "Cancelled. Nothing was charged";
    case "return-asked": return "Return started. Send it with the label from the email";
    case "returned": return "Returned. The money is on its way back";
  }
}
