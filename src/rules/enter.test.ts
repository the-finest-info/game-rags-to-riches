import { describe, expect, it } from "vitest";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { type Actions, type GameState, startGame, step, STEP_MS } from "./game";
import type { Item } from "./items";
import { doorwayAt, START_X } from "./map";

const none: Actions = { walk: null, presses: new Set() };
const right: Actions = { walk: "right", presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };
const everything: Actions = {
  walk: "right",
  presses: new Set(["enter", "pickUp"]),
};

/** The middle of the doorway of the store that is open all night. */
const DOOR = 914;
/** The character stands beside the middle. */
const BESIDE = DOOR - 7;
const ENTER = 1000 / STEP_MS;
const INSIDE = 2000 / STEP_MS;

function gameAt(x: number, ...items: readonly Item[]): GameState {
  const state = startGame(config, seededRandom());
  return { ...state, items, character: { ...state.character, x } };
}

function play(state: GameState, actions: Actions, steps = 1): GameState {
  const random = seededRandom();
  for (let i = 0; i < steps; i++) {
    state = step(state, actions, config, random);
  }
  return state;
}

const kind = (state: GameState) => state.character.activity.kind;

describe("entering a doorway", () => {
  it("knows where the doorway is", () => {
    expect(doorwayAt(BESIDE)?.middle).toBe(DOOR);
  });

  it("begins in the middle of the doorway", () => {
    expect(play(gameAt(BESIDE), enter).character).toEqual({
      x: DOOR,
      facing: "right",
      activity: {
        kind: "entering",
        elapsedMs: 0,
        durationMs: 1000,
        place: "allNightStore",
      },
    });
  });

  it("goes before walking", () => {
    const actions: Actions = { ...enter, walk: "left" };
    const after = play(gameAt(BESIDE), actions);
    expect(kind(after)).toBe("entering");
    expect(after.character.x).toBe(DOOR);
  });

  it("comes after picking up", () => {
    const coin: Item = { id: 100, kind: "coin", x: BESIDE };
    expect(kind(play(gameAt(BESIDE, coin), everything))).toBe("pickingUp");
    expect(kind(play(gameAt(BESIDE), everything))).toBe("entering");
  });

  it("does nothing away from a doorway", () => {
    expect(play(gameAt(START_X), enter).character).toEqual(
      gameAt(START_X).character,
    );
    expect(kind(play(gameAt(START_X), everything))).toBe("walking");
  });

  it("does not happen without the control", () => {
    let state = gameAt(DOOR - 20);
    for (let i = 0; i < 80; i++) {
      state = play(state, right);
      expect(kind(state)).toBe("walking");
    }
    expect(state.character.x).toBeCloseTo(DOOR + 20);
  });
});

describe("a visit", () => {
  it("lasts as long as configured, whatever the player presses", () => {
    // Within reach, so that a pick-up would be possible.
    const coin: Item = { id: 100, kind: "coin", x: DOOR };
    const begun = play(gameAt(BESIDE, coin), enter);
    const actions: Actions = { ...everything, walk: "left" };
    const goingIn = play(begun, actions, ENTER - 1);
    expect(kind(goingIn)).toBe("entering");

    const inside = play(goingIn, actions);
    expect(inside.character).toEqual({
      x: DOOR,
      facing: "right",
      activity: {
        kind: "inside",
        elapsedMs: 0,
        durationMs: 2000,
        place: "allNightStore",
        traded: true,
        refusal: null,
      },
    });

    const last = play(inside, actions, INSIDE - 1);
    expect(kind(last)).toBe("inside");
    expect(last.character).toMatchObject({ x: DOOR, facing: "right" });
    expect(last.items).toEqual([coin]);
    expect(last.player).toEqual(inside.player);
  });

  it("ends at the same doorway without a control", () => {
    const begun = play(gameAt(BESIDE), enter);
    expect(play(begun, none, ENTER + INSIDE).character).toEqual({
      x: DOOR,
      facing: "right",
      activity: { kind: "standing" },
    });
  });

  it("lets the character walk on in the step in which it ends", () => {
    const begun = play(gameAt(BESIDE), enter);
    const after = play(begun, right, ENTER + INSIDE);
    expect(kind(after)).toBe("walking");
    expect(after.character.x).toBeCloseTo(DOOR + 0.5);
  });

  it("can be repeated at once", () => {
    const begun = play(gameAt(BESIDE), enter);
    const out = play(begun, none, ENTER + INSIDE);
    expect(play(out, enter).character).toEqual(begun.character);
  });

  it("does not stop the clock", () => {
    const begun = play(gameAt(BESIDE), enter);
    expect(begun.time.elapsedMs).toBe(STEP_MS);
    const goingIn = play(begun, none, ENTER - 1);
    expect(goingIn.time.elapsedMs).toBe(1000);
    const last = play(goingIn, none, INSIDE);
    expect(kind(last)).toBe("inside");
    expect(last.time.elapsedMs).toBe(3000);
  });

  it("goes on while a new day begins", () => {
    const begun = play(gameAt(BESIDE), enter);
    const inside = play(begun, none, ENTER);
    const early = {
      ...inside,
      time: { day: 1, hour: 6, elapsedMs: 3900, playedMs: 0 },
    };
    const morning = play(early, none, 20);
    expect(morning.time).toMatchObject({ day: 2, hour: 7 });
    expect(kind(morning)).toBe("inside");
    expect(morning.items).toHaveLength(20);
  });
});
