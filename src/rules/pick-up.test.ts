import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { type Actions, type GameState, startGame, step, STEP_MS } from "./game";
import type { Item } from "./items";
import { START_X } from "./map";

const none: Actions = { walk: null, presses: new Set() };
const right: Actions = { walk: "right", presses: new Set() };
const pickUp: Actions = { walk: null, presses: new Set(["pickUp"]) };
const everything: Actions = { walk: "right", presses: new Set(["pickUp"]) };

const coin: Item = { id: 100, kind: "coin", x: START_X + 5 };

function gameWith(...items: readonly Item[]): GameState {
  return { ...startGame(testConfig, seededRandom()), items };
}

function play(
  state: GameState,
  actions: Actions,
  steps = 1,
  config: Config = testConfig,
): GameState {
  const random = seededRandom();
  for (let i = 0; i < steps; i++) {
    state = step(state, actions, config, random);
  }
  return state;
}

const kind = (state: GameState) => state.character.activity.kind;
/** The steps of a whole pick-up. */
const DURATION = 600 / STEP_MS;

describe("picking up", () => {
  it("begins at an item, also while a direction is held", () => {
    expect(play(gameWith(coin), everything).character).toEqual({
      x: START_X,
      facing: "right",
      activity: {
        kind: "pickingUp",
        elapsedMs: 0,
        durationMs: 600,
        itemId: coin.id,
      },
    });
  });

  it("does nothing away from an item", () => {
    const far = { ...coin, x: START_X + 11 };
    expect(kind(play(gameWith(far), pickUp))).toBe("standing");
    expect(kind(play(gameWith(far), everything))).toBe("walking");
  });

  it("does not happen without the control", () => {
    const after = play(gameWith(coin), right, 50);
    expect(after.items).toEqual([coin]);
    expect(after.player.moneyCents).toBe(200);
    expect(after.character.x).toBeCloseTo(START_X + 25);
  });

  it("does not begin for a bottle beyond the limit", () => {
    const state = gameWith({ ...coin, kind: "bottle" });
    const full = { ...state, player: { ...state.player, bottles: 5 } };
    const after = play(full, pickUp);
    expect(kind(after)).toBe("standing");
    expect(after.items).toHaveLength(1);
  });

  it("hands the item over once, halfway", () => {
    const begun = play(gameWith(coin), pickUp);
    const before = play(begun, none, DURATION / 2 - 1);
    expect(before.player.moneyCents).toBe(200);
    expect(before.items).toEqual([coin]);

    const half = play(before, none);
    expect(half.player.moneyCents).toBe(210);
    expect(half.items).toEqual([]);
    expect(half.character.activity).toMatchObject({ itemId: null });

    expect(play(half, none, DURATION).player.moneyCents).toBe(210);
  });

  it("stands still until the end, whatever the player presses", () => {
    const begun = play(gameWith(coin, { ...coin, id: 101 }), pickUp);
    const leftAndPickUp: Actions = { ...pickUp, walk: "left" };
    const last = play(begun, leftAndPickUp, DURATION - 1);
    expect(kind(last)).toBe("pickingUp");
    expect(last.character.x).toBe(START_X);
    expect(last.character.facing).toBe("right");
    expect(last.items).toHaveLength(1);
  });

  it("walks on at full speed in the step in which it ends", () => {
    const begun = play(gameWith(coin), pickUp);
    const after = play(begun, right, DURATION);
    expect(kind(after)).toBe("walking");
    expect(after.character.x).toBeCloseTo(START_X + 0.5);
    expect(kind(play(begun, none, DURATION))).toBe("standing");
  });

  it("hands over also when half and end fall into one step", () => {
    const quick = {
      ...testConfig,
      pickUp: { ...testConfig.pickUp, durationSeconds: 0.001 },
    };
    const after = play(play(gameWith(coin), pickUp, 1, quick), none, 1, quick);
    expect(after.player.moneyCents).toBe(210);
    expect(kind(after)).toBe("standing");
  });

  it("takes as long at night as in the daytime while the clock goes on", () => {
    const day = gameWith(coin);
    const night = { ...day, time: { ...day.time, hour: 22 } };
    for (const state of [day, night]) {
      const begun = play(state, pickUp);
      const last = play(begun, none, DURATION - 1);
      expect(kind(last)).toBe("pickingUp");
      expect(kind(play(last, none))).toBe("standing");
      expect(last.time.elapsedMs).toBe(600);
    }
  });

  it("keeps the item when a new day begins meanwhile", () => {
    const state = gameWith(coin);
    const { nightHourSeconds } = testConfig.time;
    const early = {
      ...state,
      time: {
        day: 1,
        hour: 6,
        elapsedMs: nightHourSeconds * 1000 - 100,
        playedMs: 0,
      },
    };
    const begun = play(early, pickUp);
    const morning = play(begun, none, 15);
    expect(morning.time).toMatchObject({ day: 2, hour: 7 });
    expect(morning.items).toHaveLength(14);
    const after = play(morning, none, DURATION);
    expect(after.player.moneyCents).toBe(210);
    expect(after.items).toHaveLength(13);
  });
});

describe("a new day", () => {
  it("replaces the items at 7 am and not before", () => {
    const state = gameWith(coin);
    const steps = (testConfig.time.nightHourSeconds * 1000) / STEP_MS;
    const early = {
      ...state,
      time: { day: 1, hour: 6, elapsedMs: 0, playedMs: 0 },
    };
    expect(play(early, none, steps - 1).items).toEqual([coin]);
    const { items } = play(early, none, steps);
    expect(items).toHaveLength(13);
    expect(items).not.toContainEqual(coin);
  });
});
