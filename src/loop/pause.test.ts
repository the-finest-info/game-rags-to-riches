// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createKeyboard } from "../input/keyboard";
import { type GameState, startGame, step } from "../rules/game";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { fakeVisibility } from "../testing/visibility";
import { runLoop } from "./loop";

/** A window of its own, so that no listener of another test hears the events. */
let target: Window;

beforeEach(() => {
  const frame = document.createElement("iframe");
  document.body.append(frame);
  target = frame.contentWindow as Window;
});

afterEach(() => {
  document.body.replaceChildren();
});

/** Runs the loop with the real rules and keyboard. */
function play(hidden: boolean) {
  const visibility = fakeVisibility(hidden);
  const keyboard = createKeyboard(target);
  const random = seededRandom();
  let next: ((time: number) => void) | undefined;
  let state: GameState = startGame(config, random);
  runLoop({
    frames: (callback) => {
      next = callback;
    },
    visibility,
    onStep: () => {
      state = step(state, keyboard.read(), config, random);
    },
    onDraw: () => undefined,
    onPause: () => keyboard.clear(),
  });
  return {
    visibility,
    state: () => state,
    pictures: (...times: readonly number[]) => {
      for (const time of times) {
        next?.(time);
      }
    },
    press: (key: string) => {
      const init = { key, cancelable: true };
      target.dispatchEvent(new KeyboardEvent("keydown", init));
    },
  };
}

describe("a hidden page", () => {
  it("changes nothing, even if the browser goes on with pictures", () => {
    const game = play(false);
    game.pictures(0, 100);
    const before = game.state();
    expect(before.time.elapsedMs).toBe(100);

    game.visibility.set(true);
    game.pictures(200, 300, 5000);
    expect(game.state()).toBe(before);
  });

  it("makes nothing up when it is shown again", () => {
    const game = play(false);
    game.pictures(0, 100);
    const before = game.state();
    game.visibility.set(true);
    game.visibility.set(false);
    game.pictures(60_000);
    expect(game.state()).toBe(before);
    game.pictures(60_050);
    expect(game.state().time.elapsedMs).toBe(150);
  });

  it("drops the part of a step that was left", () => {
    const game = play(false);
    game.pictures(0, 109);
    expect(game.state().time.elapsedMs).toBe(100);
    game.visibility.set(true);
    game.visibility.set(false);
    game.pictures(1000, 1009);
    expect(game.state().time.elapsedMs).toBe(100);
    game.pictures(1010);
    expect(game.state().time.elapsedMs).toBe(110);
  });

  it("forgets the held key", () => {
    const game = play(false);
    game.press("ArrowRight");
    game.pictures(0, 100);
    const { x } = game.state().character;
    expect(game.state().character.activity.kind).toBe("walking");

    game.visibility.set(true);
    game.visibility.set(false);
    game.pictures(1000, 1100);
    expect(game.state().character).toMatchObject({
      x,
      activity: { kind: "standing" },
    });
  });

  it("keeps a key that is pressed after the return", () => {
    const game = play(false);
    game.pictures(0);
    game.visibility.set(true);
    game.visibility.set(false);
    game.press("ArrowRight");
    game.pictures(1000, 1100);
    expect(game.state().character.activity.kind).toBe("walking");
  });

  it("begins the game only when it is shown for the first time", () => {
    const game = play(true);
    const start = game.state();
    game.pictures(0, 100, 200);
    expect(game.state()).toBe(start);
    game.visibility.set(false);
    game.pictures(5000);
    expect(game.state()).toBe(start);
    game.pictures(5100);
    expect(game.state().time.elapsedMs).toBe(100);
  });
});
