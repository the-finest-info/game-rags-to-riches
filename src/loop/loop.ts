import { STEP_MS } from "../rules/game";

/** The most time that is made up after a picture that took long. */
export const MAX_CATCH_UP_MS = 250;

/** Tells whether the player can see the page. */
export interface Visibility {
  readonly isHidden: () => boolean;
  /** Calls back whenever the page was hidden or shown. */
  readonly onChange: (callback: () => void) => void;
}

export interface LoopOptions {
  /** Calls back once with the time in milliseconds when the next picture is due. */
  readonly frames: (callback: (time: number) => void) => void;
  readonly visibility: Visibility;
  readonly onStep: () => void;
  readonly onDraw: () => void;
  /** Called when the page becomes hidden; there are no steps until it is shown again. */
  readonly onPause: () => void;
  /** Called when the page is shown again. */
  readonly onResume: () => void;
}

/** Turns real time into steps of a fixed length and draws once per picture of the browser. */
export function runLoop({
  frames,
  visibility,
  onStep,
  onDraw,
  onPause,
  onResume,
}: LoopOptions): void {
  let last: number | undefined;
  let store = 0;

  const makeSteps = (time: number) => {
    // Whole milliseconds add up without rounding errors.
    const now = Math.round(time);
    const passed = now - (last ?? now);
    last = now;
    store += Math.min(Math.max(passed, 0), MAX_CATCH_UP_MS);
    while (store >= STEP_MS) {
      store -= STEP_MS;
      onStep();
    }
  };

  const picture = (time: number) => {
    if (!visibility.isHidden()) {
      makeSteps(time);
    }
    onDraw();
    frames(picture);
  };

  visibility.onChange(() => {
    if (visibility.isHidden()) {
      // The next picture only remembers its time again.
      last = undefined;
      store = 0;
      onPause();
    } else {
      onResume();
    }
  });
  frames(picture);
}
