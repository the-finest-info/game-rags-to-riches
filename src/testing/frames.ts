import type { LoopOptions } from "../loop/loop";

/** Stands in for the browser, which calls back once for each request of a picture. */
export function fakeFrames(): {
  readonly frames: LoopOptions["frames"];
  /** Shows a picture at each of the times. */
  show(...times: readonly number[]): void;
} {
  let next: ((time: number) => void) | undefined;
  return {
    frames: (callback) => {
      next = callback;
    },
    show: (...times) => {
      for (const time of times) {
        const callback = next;
        next = undefined;
        callback?.(time);
      }
    },
  };
}
