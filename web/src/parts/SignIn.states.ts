import { states } from "../workbench/states";
import SignIn from "./SignIn.vue";

const $act = { "Send it": (it: { $el: HTMLFormElement }) => it.$el.requestSubmit() };

export default states(SignIn, "The demo sign-in. It knows the accounts of this browser.", {
  "a shopper": { $act, $width: 420 },
  "the store manager": { manager: true, $act, $width: 420 },
});
