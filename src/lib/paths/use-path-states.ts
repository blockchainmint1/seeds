/**
 * For a component that reads a launch-path switch while it renders, directly or through a rule
 * such as swapPairFor or depositStates: call usePathStates() at its top. The component is then
 * drawn again when a switch changes on a page left open, and keeps everything a member has typed.
 * The test next to this file lists every page file that needs it.
 */
import { useSyncExternalStore } from "react";
import { pathStatesVersion, subscribePathStates } from "./state";

export function usePathStates(): number {
  return useSyncExternalStore(subscribePathStates, pathStatesVersion, () => 0);
}
