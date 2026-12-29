import { describe, expect, it } from "vitest";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { cities, type CityName } from "./cities";
import { type Actions, type GameState, startGame, step, STEP_MS } from "./game";
import type { Item } from "./items";
import { arrivalAt, stationPlaceAt } from "./map";

const none: Actions = { walk: null, presses: new Set() };
const right: Actions = { walk: "right", presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };
const everything: Actions = {
  walk: "left",
  presses: new Set(["enter", "pickUp"]),
};

const BOARD = 1000 / STEP_MS;
const RIDE = 1500 / STEP_MS;

/** Where the door to a city is in the station of another one. */
function doorOf(from: CityName, to: CityName): number {
  const doors = cities[0].station.doors;
  const middle = (name: CityName) => {
    const [door] = doors.filter((candidate) => candidate.to === name);
    return door.x + door.width / 2;
  };
  return arrivalAt(from) - middle(from) + middle(to);
}

const DOOR = doorOf("South City", "West City");
/** At the door, but not in its middle. */
const AT = DOOR - 7;

function gameAt(
  x: number,
  tickets: number,
  ...items: readonly Item[]
): GameState {
  const state = startGame(config, seededRandom());
  return {
    ...state,
    items,
    character: { ...state.character, x },
    player: { ...state.player, tickets },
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

const rides = cities.flatMap(({ name: from }) =>
  cities
    .filter(({ name }) => name !== from)
    .map(({ name: to }) => ({ from, to })),
);

describe("a ride", () => {
  it("is possible between any two cities", () => {
    expect(rides).toHaveLength(12);
  });

  it.each(rides)("leads from $from to $to for one ticket", ({ from, to }) => {
    const start = gameAt(doorOf(from, to), 1);
    const begun = play(start, enter);
    expect(begun.character.activity).toMatchObject({ kind: "boarding", to });
    const last = play(begun, none, BOARD + RIDE - 1);
    expect(kind(last)).toBe("riding");
    const there = play(last, none);
    expect(there.character).toEqual({
      x: arrivalAt(to),
      facing: "right",
      activity: { kind: "standing" },
    });
    expect(there.player).toEqual({ ...start.player, tickets: 0 });
  });

  it("begins in the middle of the door and takes the ticket at once", () => {
    const begun = play(gameAt(AT, 3), enter);
    expect(begun.character).toEqual({
      x: DOOR,
      facing: "right",
      activity: {
        kind: "boarding",
        elapsedMs: 0,
        durationMs: 1000,
        to: "West City",
      },
    });
    expect(begun.player.tickets).toBe(2);
  });

  it("goes on whatever the player presses", () => {
    const coin: Item = { id: 100, kind: "coin", x: DOOR };
    const bottle: Item = {
      id: 101,
      kind: "bottle",
      x: arrivalAt("West City"),
    };
    const start = gameAt(AT, 3, coin, bottle);
    const begun = play(start, enter);
    const goingIn = play(begun, everything, BOARD - 1);
    expect(kind(goingIn)).toBe("boarding");
    const riding = play(goingIn, everything);
    expect(riding.character).toEqual({
      x: DOOR,
      facing: "right",
      activity: {
        kind: "riding",
        elapsedMs: 0,
        durationMs: 1500,
        to: "West City",
      },
    });
    const last = play(riding, everything, RIDE - 1);
    expect(kind(last)).toBe("riding");
    expect(last.character).toMatchObject({ x: DOOR, facing: "right" });

    // Used up, although the bottle is within reach at the arrival.
    const there = play(last, { ...everything, walk: null });
    expect(kind(there)).toBe("standing");
    expect(there.items).toEqual([coin, bottle]);
    expect(there.player).toEqual({ ...start.player, tickets: 2 });
  });

  it("lets the character walk on in the step in which it ends", () => {
    const begun = play(gameAt(AT, 1), enter);
    const after = play(begun, right, BOARD + RIDE);
    expect(kind(after)).toBe("walking");
    expect(after.character.x).toBeCloseTo(arrivalAt("West City") + 0.5);
  });

  it("keeps the side the character faces", () => {
    const start = gameAt(AT, 1);
    const left: GameState = {
      ...start,
      character: { ...start.character, facing: "left" },
    };
    const there = play(play(left, enter), none, BOARD + RIDE);
    expect(there.character.facing).toBe("left");
  });

  it("can be followed by another one", () => {
    const there = play(play(gameAt(AT, 2), enter), none, BOARD + RIDE);
    const x = doorOf("West City", "South City");
    const back = play(
      play({ ...there, character: { ...there.character, x } }, enter),
      none,
      BOARD + RIDE,
    );
    expect(back.character.x).toBe(arrivalAt("South City"));
    expect(back.player.tickets).toBe(0);
  });

  it("comes after picking up and before walking", () => {
    const coin: Item = { id: 100, kind: "coin", x: AT };
    expect(kind(play(gameAt(AT, 1, coin), everything))).toBe("pickingUp");
    expect(kind(play(gameAt(AT, 1), everything))).toBe("boarding");
  });

  it.each([
    ["without a ticket", AT, 0],
    ["at the closed door", arrivalAt("South City"), 3],
  ])("does not begin %s", (_, x, tickets) => {
    const start = gameAt(x, tickets);
    const standing = play(start, enter);
    expect(standing.character).toEqual(start.character);
    const after = play(start, { ...enter, walk: "right" });
    expect(kind(after)).toBe("walking");
    expect(after.character.x).toBeCloseTo(x + 0.5);
    expect(after.player).toEqual(start.player);
  });

  it.each([12, 22])("lasts as long at %d o'clock, and time passes", (hour) => {
    const start = {
      ...gameAt(AT, 1),
      time: { day: 1, hour, elapsedMs: 0, playedMs: 0 },
    };
    const goingIn = play(play(start, enter), none, BOARD - 1);
    expect(kind(goingIn)).toBe("boarding");
    const riding = play(goingIn, none);
    expect(kind(riding)).toBe("riding");
    expect(riding.time.elapsedMs).toBe(1000 + STEP_MS);
    const last = play(riding, none, RIDE - 1);
    expect(kind(last)).toBe("riding");
    expect(last.time.elapsedMs).toBe(2500);
    expect(kind(play(last, none))).toBe("standing");
  });

  it("goes on while a new day begins", () => {
    const riding = play(play(gameAt(AT, 1), enter), none, BOARD);
    const early = {
      ...riding,
      time: { day: 1, hour: 6, elapsedMs: 3900, playedMs: 0 },
    };
    const morning = play(early, none, 20);
    expect(morning.time).toMatchObject({ day: 2, hour: 7 });
    expect(kind(morning)).toBe("riding");
    expect(morning.items).toHaveLength(13);
  });

  it("does not happen without the control", () => {
    const { station } = cities[0];
    const start = gameAt(station.x, 3);
    let state = start;
    let doors = 0;
    while (state.character.x < station.x + station.width) {
      state = play(state, right);
      expect(kind(state)).toBe("walking");
      doors += stationPlaceAt(state.character.x)?.kind === "door" ? 1 : 0;
    }
    expect(doors).toBeGreaterThan(0);
    expect(state.player).toEqual(start.player);
  });
});
