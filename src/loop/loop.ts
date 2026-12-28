import { STEP_MS } from "../rules/game";

/** The most time that is made up after a picture that took long. */
export const MAX_CATCH_UP_MS = 250;

export interface LoopOptions {
  /** Calls back once with the time in milliseconds when the next picture is due. */
  readonly frames: (callback: (time: number) => void) => void;
  readonly onStep: () => void;
  readonly onDraw: () => void;
}

/** Turns real time into steps of a fixed length and draws once per picture of the browser. */
export function runLoop({ frames, onStep, onDraw }: LoopOptions): void {
  let last: number | undefined;
  let store = 0;

  const picture = (time: number) => {
    // Whole milliseconds add up without rounding errors.
    const now = Math.round(time);
    const passed = now - (last ?? now);
    last = now;
    store += Math.min(Math.max(passed, 0), MAX_CATCH_UP_MS);
    while (store >= STEP_MS) {
      store -= STEP_MS;
      onStep();
    }
    onDraw();
    frames(picture);
  };
  frames(picture);
}
