// What a states file gives. X.states.ts stands next to X.vue, and the workbench finds it.
// The scripts check the router, and so this folder, without the types of Vite. The next line adds them.
/// <reference types="vite/client" />
import type { Component, VNodeChild } from "vue";

/** A component with slots has two constructors. The first one has its props. */
type Instance<C> = C extends { new (...args: never[]): infer I; new (...args: never[]): unknown } ? I : never;
type Props<C> = Instance<C> extends { $props: infer P } ? P : never;

/** What a state can give next to the props. */
export interface Extras<C> {
  /** The content of the default slot. */
  $slot?: string | (() => VNodeChild);
  /** Classes of the ground it stands on, for example "rod-6 on-dark". */
  $ground?: string;
  $width?: number;
  $height?: number;
  /** For a part of a drawing: it stands in an SVG of this width and height. */
  $svg?: [number, number];
  /** The address that the component takes for its own. */
  $route?: string;
  /** Buttons above the state. */
  $act?: Record<string, (it: Instance<C>) => void>;
  /** The props that an event changes, so that the component works here. v-model works without this. */
  $on?: Record<string, (props: Props<C>, ...args: never[]) => Partial<Props<C>> | Promise<Partial<Props<C>>>>;
  /** Shows only after a click, because it writes an error to the console. */
  $closed?: boolean;
}

export type State = Record<string, unknown> & Extras<Component>;
export interface Stated { component: Component; about: string; list: Record<string, State> }

/** Each state is one set of props. A wrong or missing prop is a type error. */
export const states = <C extends Component>(component: C, about: string, list: Record<string, NoInfer<Props<C> & Extras<C>>>): Stated =>
  ({ component, about, list: list as unknown as Record<string, State> });
