import type { Visibility } from "../loop/loop";

/** Stands in for the browser, which shows or hides the page. */
export function fakeVisibility(hidden = false): Visibility & {
  set(hidden: boolean): void;
} {
  let report: (() => void) | undefined;
  return {
    isHidden: () => hidden,
    onChange: (callback) => {
      report = callback;
    },
    set: (value) => {
      hidden = value;
      report?.();
    },
  };
}
