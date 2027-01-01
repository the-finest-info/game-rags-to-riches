import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import type { CharacterState } from "./character";
import type { PlaceKind } from "./cities";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
  STEP_MS,
} from "./game";
import { arrivalAt, cityAt, doorwayAt, stationPlaceAt } from "./map";
import { isOver } from "./survival";

type Activity = CharacterState["activity"];

const config: Config = {
  ...testConfig,
  runDown: { fullFoodHours: 50, fullRestHours: 100, fullAlcoholHours: 20 },
};
const none: Actions = { walk: null, presses: new Set() };
const newGame: Actions = { walk: null, presses: new Set(["newGame"]) };
const everything: Actions = {
  walk: "right",
  presses: new Set(["enter", "pickUp"]),
};
/** So little that one step uses it up. */
const LAST = 0.0001;
const STORE = 914;

function gameWith(
  player: Partial<PlayerState>,
  activity: Activity = { kind: "standing" },
  { x = STORE, hour = 12, items = [] as GameState["items"] } = {},
): GameState {
  const start = startGame(config, seededRandom());
  return {
    ...start,
    items,
    time: { ...start.time, hour },
    character: { ...start.character, x, activity },
    player: { ...start.player, food: 50, rest: 50, alcohol: 0, ...player },
  };
}

function play(
  state: GameState,
  actions: Actions,
  steps = 1,
  using = config,
): GameState {
  const random = seededRandom();
  for (let i = 0; i < steps; i++) {
    state = step(state, actions, using, random);
  }
  return state;
}

const lastStep = { elapsedMs: 990, durationMs: 1000 };
const entering = (place: PlaceKind): Activity => ({
  ...lastStep,
  kind: "entering",
  place,
});
const sleeping: Activity = {
  kind: "sleeping",
  elapsedMs: 1990,
  durationMs: 2000,
  restPerHour: 5,
};

describe("isOver", () => {
  it.each([
    [1, 0, 0, false],
    [1, 0, 50, false],
    [1, 50, 0, false],
    [0, 50, 50, false],
    [0, LAST, LAST, false],
    [0, 0, 50, true],
    [0, 50, 0, true],
    [0, 0, 0, true],
  ])(
    "with alcohol %d, food %d and rest %d is %s",
    (alcohol, food, rest, expected) => {
      expect(isOver(gameWith({ alcohol, food, rest }))).toBe(expected);
    },
  );

  it("spares only a sleeping character that has food", () => {
    expect(isOver(gameWith({ rest: 0 }, sleeping))).toBe(false);
    expect(isOver(gameWith({ food: 0 }, sleeping))).toBe(true);
    expect(isOver(gameWith({ food: 0, alcohol: 1 }, sleeping))).toBe(false);
  });
});

describe("the last step of the game", () => {
  const coin = [{ id: 100, kind: "coin", x: STORE }] as const;
  // In front of a door of the station that leads to another city.
  let door = 0;
  while (stationPlaceAt(door)?.kind !== "door") {
    door++;
  }
  door += 5;

  it.each<[string, Activity, { x?: number; items?: typeof coin }]>([
    ["standing", { kind: "standing" }, {}],
    ["standing at an item", { kind: "standing" }, { items: coin }],
    ["standing at the subway", { kind: "standing" }, { x: door }],
    ["walking", { kind: "walking" }, { x: 700 }],
    [
      "picking up",
      { kind: "pickingUp", elapsedMs: 290, durationMs: 600, itemId: 100 },
      { items: coin },
    ],
    [
      "coming up again",
      { kind: "pickingUp", elapsedMs: 590, durationMs: 600, itemId: null },
      {},
    ],
    ["buying a ticket", { ...lastStep, kind: "buying" }, {}],
    ["boarding", { ...lastStep, kind: "boarding", to: "West City" }, {}],
    ["riding", { ...lastStep, kind: "riding", to: "West City" }, {}],
    ["going in", entering("butcher"), {}],
    ["selling a bottle", entering("allNightStore"), {}],
    [
      "being inside",
      {
        ...lastStep,
        kind: "inside",
        place: "bar",
        traded: true,
        refusal: null,
      },
      {},
    ],
  ])("lets nothing else happen while %s", (_, activity, where) => {
    expect(stationPlaceAt(door)?.kind).toBe("door");
    for (const empty of ["food", "rest"] as const) {
      const before = gameWith({ [empty]: LAST }, activity, where);
      const after = play(before, everything);
      expect(isOver(before)).toBe(false);
      expect(isOver(after)).toBe(true);
      expect(after.character).toEqual(before.character);
      expect(after.items).toEqual(before.items);
      const { food, rest } = after.player;
      expect(after.player).toEqual({ ...before.player, food, rest });
      expect(after.player[empty]).toBe(0);
      expect(after.time.elapsedMs).toBe(STEP_MS);
    }
  });

  it("comes when the alcohol runs out and food or rest is empty", () => {
    for (const empty of ["food", "rest"] as const) {
      const before = gameWith({ [empty]: 0, alcohol: LAST });
      expect(isOver(before)).toBe(false);
      expect(isOver(play(before, none))).toBe(true);
    }
  });

  const rich = { moneyCents: 5000, bottles: 0 };

  it.each<[string, PlaceKind, Partial<PlayerState>, Partial<PlayerState>]>([
    ["a snack", "allNightStore", { food: LAST }, { moneyCents: 4900 }],
    ["a snack", "allNightStore", { rest: LAST }, { moneyCents: 4900 }],
    ["a free meal", "soupKitchen", { food: LAST }, { moneyCents: 5000 }],
    ["a drink", "bar", { rest: LAST }, { moneyCents: 4780, alcohol: 50 }],
    ["a drink", "bar", { food: LAST }, { moneyCents: 4780, alcohol: 50 }],
  ])("is prevented by %s in the %s", (_, place, player, expected) => {
    const before = gameWith({ ...rich, ...player }, entering(place));
    const after = play(before, none);
    expect(isOver(after)).toBe(false);
    expect(after.character.activity.kind).toBe("inside");
    expect(after.player).toMatchObject(expected);
  });

  it.each<[string, PlaceKind, Partial<PlayerState>]>([
    ["a free meal without rest", "soupKitchen", { rest: LAST }],
    ["a snack without the money", "snackBar", { food: LAST, moneyCents: 5 }],
    ["bones", "butcher", { food: LAST }],
  ])("is not prevented by %s, and nothing is paid", (_, place, player) => {
    const before = gameWith({ ...rich, ...player }, entering(place));
    const after = play(before, none);
    expect(isOver(after)).toBe(true);
    expect(after.character).toEqual(before.character);
    expect(after.player.moneyCents).toBe(before.player.moneyCents);
    expect(after.player.bones).toBe(before.player.bones);
  });

  it.each(["hostel", "westRooms"] as const)(
    "is prevented by a bed in the %s only with food",
    (place) => {
      const night = { hour: 22 };
      const tired = gameWith({ ...rich, rest: LAST }, entering(place), night);
      const asleep = play(tired, none);
      expect(asleep.character.activity.kind).toBe("sleeping");
      expect(asleep.player.moneyCents).toBeLessThan(5000);
      expect(isOver(asleep)).toBe(false);
      const awake = play(asleep, none, 200);
      expect(awake.time).toMatchObject({ day: 2, hour: 7 });
      expect(isOver(awake)).toBe(false);

      const hungry = gameWith({ ...rich, food: LAST }, entering(place), night);
      const after = play(hungry, none);
      expect(isOver(after)).toBe(true);
      expect(after.character).toEqual(hungry.character);
      expect(after.player).toMatchObject({
        moneyCents: 5000,
        roomUntilDay: {},
      });
    },
  );
});

describe("waking up", () => {
  it.each([
    ["the alcohol has worn off", { food: 0, alcohol: 5 }, 10],
    ["no food is left by configuration", { food: 15 }, 0],
  ])("ends the game at the door if %s", (_, player, foodLeft) => {
    const using = { ...config, sleep: { ...config.sleep, foodLeft } };
    const asleep = gameWith(player, sleeping, { hour: 20 });
    expect(isOver(asleep)).toBe(false);
    const awake = play(asleep, everything, 1, using);
    expect(isOver(awake)).toBe(true);
    expect(awake.time).toMatchObject({ day: 2, hour: 7, elapsedMs: 0 });
    expect(awake.character).toEqual({
      ...asleep.character,
      activity: { kind: "standing" },
    });
    expect(play(awake, everything, 100, using)).toEqual(awake);
  });
});

describe("after the end", () => {
  // In another city, with a room, on a later day.
  const start = gameWith(
    { food: 0, roomUntilDay: { westRooms: 9 }, moneyCents: 7 },
    { kind: "walking" },
    { x: arrivalAt("West City"), hour: 15 },
  );
  const over: GameState = { ...start, time: { ...start.time, day: 5 } };

  it("nothing changes any more", () => {
    expect(isOver(over)).toBe(true);
    expect(play(over, everything, 2000)).toEqual(over);
    expect(play(over, { ...everything, walk: "left" }, 10)).toEqual(over);
  });

  it("a new game is like the first one", () => {
    expect(cityAt(over.character.x)?.name).toBe("West City");
    const again = step(over, newGame, config, seededRandom(7));
    expect(again).toEqual(startGame(config, seededRandom(7)));
    expect(isOver(again)).toBe(false);
    expect(play(again, everything).character).not.toEqual(again.character);
  });

  it("a new game does not begin before", () => {
    const going = gameWith({}, { kind: "standing" });
    expect(play(going, newGame)).toEqual(play(going, none));
    const last = gameWith({ food: LAST });
    expect(play(last, newGame)).toEqual(play(last, none));
    expect(isOver(play(last, newGame))).toBe(true);
  });
});

it("the tests stand at the door they mean", () => {
  expect(doorwayAt(STORE)?.place).toBe("allNightStore");
});
