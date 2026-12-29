import { describe, expect, it } from "vitest";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { cities } from "./cities";
import { type Actions, type GameState, startGame, step, STEP_MS } from "./game";
import type { Item } from "./items";

const none: Actions = { walk: null, presses: new Set() };
const right: Actions = { walk: "right", presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };
const everything: Actions = {
  walk: "right",
  presses: new Set(["enter", "pickUp"]),
};

const [{ station }] = cities;
const WINDOW = station.x + station.window.x;
/** At the window, but not in its middle. */
const AT = WINDOW + 10;
/** The configured second. */
const BUY = 1000 / STEP_MS;
const PRICE = config.subway.ticketPriceCents;

function gameAt(
  x: number,
  moneyCents: number,
  ...items: readonly Item[]
): GameState {
  const state = startGame(config, seededRandom());
  return {
    ...state,
    items,
    character: { ...state.character, x },
    player: { ...state.player, moneyCents },
  };
}

function play(state: GameState, actions: Actions, steps = 1): GameState {
  const random = seededRandom();
  for (let i = 0; i < steps; i++) {
    state = step(state, actions, config, random);
  }
  return state;
}

const kind = (state: GameState) => state.character.activity.kind;

describe("buying a ticket", () => {
  it("begins where the character stands", () => {
    expect(play(gameAt(AT, PRICE), enter).character).toEqual({
      x: AT,
      facing: "right",
      activity: { kind: "buying", elapsedMs: 0, durationMs: 1000 },
    });
  });

  it("hands over money and ticket at its end, not before", () => {
    const start = gameAt(AT, 500);
    const last = play(play(start, enter), none, BUY - 1);
    expect(kind(last)).toBe("buying");
    expect(last.player).toEqual(start.player);

    const done = play(last, none);
    expect(done.character).toEqual(start.character);
    expect(done.player).toEqual({
      ...start.player,
      moneyCents: 500 - PRICE,
      tickets: start.player.tickets + 1,
    });
  });

  it("takes the last cent", () => {
    const done = play(play(gameAt(AT, PRICE), enter), none, BUY);
    expect(done.player.moneyCents).toBe(0);
  });

  it("does not begin when a cent is missing, and does not stop the character", () => {
    const start = gameAt(AT, PRICE - 1);
    const after = play(start, { ...enter, walk: "right" });
    expect(kind(after)).toBe("walking");
    expect(after.character.x).toBeCloseTo(AT + 0.5);
    expect(after.player).toEqual(start.player);
    expect(kind(play(start, enter))).toBe("standing");
  });

  it("comes after picking up and before walking", () => {
    const coin: Item = { id: 100, kind: "coin", x: AT };
    expect(kind(play(gameAt(AT, PRICE, coin), everything))).toBe("pickingUp");
    expect(kind(play(gameAt(AT, PRICE), everything))).toBe("buying");
  });

  it("goes on whatever the player presses, and sells one ticket only", () => {
    const coin: Item = { id: 100, kind: "coin", x: AT };
    const start = gameAt(AT, 1000, coin);
    const actions: Actions = { ...everything, walk: "left" };
    const last = play(play(start, enter), actions, BUY - 1);
    expect(kind(last)).toBe("buying");
    expect(last.character).toMatchObject({ x: AT, facing: "right" });
    expect(last.items).toEqual([coin]);

    const done = play(play(last, enter), none, 2 * BUY);
    expect(kind(done)).toBe("standing");
    expect(done.player).toMatchObject({
      moneyCents: 1000 - PRICE,
      tickets: start.player.tickets + 1,
    });
  });

  it("lets the character walk on in the step in which it ends", () => {
    const begun = play(gameAt(AT, PRICE), enter);
    const after = play(begun, right, BUY);
    expect(kind(after)).toBe("walking");
    expect(after.character.x).toBeCloseTo(AT + 0.5);
  });

  it("can be repeated; the tickets are kept when a new day begins", () => {
    let state = gameAt(AT, 10 * PRICE);
    const before = state.player.tickets;
    for (let i = 0; i < 10; i++) {
      state = play(play(state, enter), none, BUY);
    }
    expect(state.player).toMatchObject({ moneyCents: 0, tickets: before + 10 });
    const early = { ...state, time: { day: 1, hour: 6, elapsedMs: 3990 } };
    const morning = play(early, none);
    expect(morning.time.day).toBe(2);
    expect(morning.player.tickets).toBe(before + 10);
  });

  it.each([12, 22])("lasts as long at %d o'clock, and time passes", (hour) => {
    const start = {
      ...gameAt(AT, PRICE),
      time: { day: 1, hour, elapsedMs: 0 },
    };
    const last = play(play(start, enter), none, BUY - 1);
    expect(kind(last)).toBe("buying");
    expect(last.time.elapsedMs).toBe(1000);
    expect(kind(play(last, none))).toBe("standing");
  });

  it.each([
    ["at the closed door", station.x + station.doors[2].x],
    ["beside the window", WINDOW - 2],
  ])("does not begin %s", (_, x) => {
    const start = gameAt(x, 1000);
    expect(play(start, enter).character).toEqual(start.character);
    const after = play(start, { ...enter, walk: "right" });
    expect(kind(after)).toBe("walking");
    expect(play(after, none, BUY).player).toEqual(start.player);
  });

  it("does not begin at an open door", () => {
    const start = gameAt(station.x + station.doors[0].x, 1000);
    const after = play(start, enter);
    expect(kind(after)).toBe("standing");
    expect(after.player).toEqual(start.player);
  });

  it("does not happen without the control", () => {
    const start = gameAt(WINDOW - 20, 1000);
    let state = start;
    for (let i = 0; i < 2 * (station.window.width + 40); i++) {
      state = play(state, right);
      expect(kind(state)).toBe("walking");
    }
    expect(state.character.x).toBeGreaterThan(WINDOW + station.window.width);
    expect(state.player).toEqual(start.player);
  });
});
