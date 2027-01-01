import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkConfig, type Config } from "../config/config";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import type { CharacterState } from "./character";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
  STEP_MS,
} from "./game";
import { doorwayAt } from "./map";
import { goToRoom } from "./rooms";
import { isDrunk, runDown } from "./survival";
import { isDaytime, MORNING, stepTime } from "./time";
import { trade } from "./trades";

/** Two percent of food, one of rest and five of alcohol an hour; nobody gets drunk, which would keep the rest. */
const config: Config = {
  ...testConfig,
  runDown: { fullFoodHours: 50, fullRestHours: 100, fullAlcoholHours: 20 },
  drunk: { aboveAlcohol: 100 },
};
const none: Actions = { walk: null, presses: new Set() };
const DAY_HOUR = 10_000;
const NIGHT_HOUR = 4000;

function gameAt(
  hour: number,
  player: Partial<PlayerState> = {},
  activity: CharacterState["activity"] = { kind: "standing" },
  elapsedMs = 0,
  using = config,
): GameState {
  const start = startGame(using, seededRandom());
  return {
    ...start,
    time: { ...start.time, hour, elapsedMs },
    character: { ...start.character, activity },
    player: { ...start.player, food: 80, rest: 70, alcohol: 60, ...player },
  };
}

function play(state: GameState, ms: number, using = config): GameState {
  const random = seededRandom();
  for (let passed = 0; passed < ms; passed += STEP_MS) {
    state = step(state, none, using, random);
  }
  return state;
}

function expectValues(
  { player }: Pick<GameState, "player">,
  food: number,
  rest: number,
  alcohol: number,
) {
  expect(player.food).toBeCloseTo(food, 8);
  expect(player.rest).toBeCloseTo(rest, 8);
  expect(player.alcohol).toBeCloseTo(alcohol, 8);
}

describe("runDown", () => {
  const { player } = gameAt(12);

  it("takes from each value its own part of an hour", () => {
    expectValues({ player: runDown(player, 1, config) }, 78, 69, 55);
    expectValues({ player: runDown(player, 0.5, config) }, 79, 69.5, 57.5);
  });

  it("changes nothing else and not its input", () => {
    const copy = structuredClone(player);
    const after = runDown(player, 3, config);
    expect(player).toEqual(copy);
    const { food, rest, alcohol } = player;
    expect({ ...after, food, rest, alcohol }).toEqual(player);
  });

  it("stops at empty", () => {
    expect(runDown(player, 1000, config)).toMatchObject({
      food: 0,
      rest: 0,
      alcohol: 0,
    });
  });

  it("counts a remainder that is only a rounding error as empty", () => {
    const nearly = { ...player, food: 2 + 1e-10, rest: 1 + 1e-10 };
    expect(runDown(nearly, 1, config)).toMatchObject({ food: 0, rest: 0 });
    const more = { ...player, food: 2 + 1e-6 };
    expect(runDown(more, 1, config).food).toBeGreaterThan(0);
  });
});

describe("the time that passes", () => {
  it("takes as much in an hour of the daytime as at night", () => {
    expectValues(play(gameAt(12), DAY_HOUR), 78, 69, 55);
    expectValues(play(gameAt(22), NIGHT_HOUR), 78, 69, 55);
  });

  it("takes it evenly", () => {
    expectValues(play(gameAt(12), DAY_HOUR / 4), 79.5, 69.75, 58.75);
    expectValues(play(gameAt(22), NIGHT_HOUR / 4), 79.5, 69.75, 58.75);
  });

  it("counts each part with the length of its hour at 8 pm and 7 am", () => {
    const evening = gameAt(19, {}, undefined, DAY_HOUR / 2);
    expectValues(play(evening, DAY_HOUR / 2 + NIGHT_HOUR / 2), 78, 69, 55);
    const morning = gameAt(6, {}, undefined, NIGHT_HOUR / 2);
    expectValues(play(morning, NIGHT_HOUR / 2 + DAY_HOUR / 2), 78, 69, 55);
  });

  it("counts hours that are shorter than a step", () => {
    const short: Config = {
      ...config,
      time: { daytimeHourSeconds: 0.004, nightHourSeconds: 0.002 },
    };
    // One hour of the daytime and three of the night.
    expectValues(play(gameAt(19), STEP_MS, short), 72, 66, 40);
    // The last hour of the night and two of the daytime.
    expectValues(play(gameAt(6), STEP_MS, short), 74, 67, 45);
    // Two hours and a half of the daytime.
    expectValues(play(gameAt(10), STEP_MS, short), 75, 67.5, 47.5);
  });

  it("shares a step between two hours of different length", () => {
    const uneven: Config = {
      ...config,
      time: { daytimeHourSeconds: 0.025, nightHourSeconds: 0.015 },
    };
    expectValues(play(gameAt(19), 25 + 15, uneven), 76, 68, 50);
    expectValues(play(gameAt(6), 15 + 25, uneven), 76, 68, 50);
  });

  const timed = { elapsedMs: 0, durationMs: 60_000 };
  it.each<CharacterState["activity"]>([
    { kind: "standing" },
    { kind: "pickingUp", ...timed, itemId: null },
    { kind: "entering", ...timed, place: "foodShop" },
    {
      kind: "inside",
      ...timed,
      place: "foodShop",
      traded: false,
      refusal: null,
    },
    { kind: "buying", ...timed },
    { kind: "boarding", ...timed, to: "West City" },
    { kind: "riding", ...timed, to: "West City" },
  ])("takes it while $kind", (activity) => {
    const after = play(gameAt(12, {}, activity), DAY_HOUR);
    expect(after.character.activity.kind).toBe(activity.kind);
    expectValues(after, 78, 69, 55);
  });

  it("takes it while walking", () => {
    const random = seededRandom();
    let state = gameAt(12);
    for (let passed = 0; passed < DAY_HOUR; passed += STEP_MS) {
      state = step(state, { ...none, walk: "right" }, config, random);
    }
    expect(state.character.activity.kind).toBe("walking");
    expectValues(state, 78, 69, 55);
  });
});

describe("a night in a bed", () => {
  const SLEEP = 2000;

  /** Sleeps until 7 am, from 8 pm for eleven hours, with a rest of five an hour. */
  function sleep(
    player: Partial<PlayerState>,
    foodLeft = 10,
    place: "hostel" | "westRooms" = "hostel",
    [hour, elapsedMs] = [20, 0],
  ) {
    const using = { ...config, sleep: { ...config.sleep, foodLeft } };
    const rich = { moneyCents: 5000, ...player };
    const asleep = goToRoom(
      place,
      gameAt(hour, rich, undefined, elapsedMs),
      using,
    );
    expect(asleep.character.activity.kind).toBe("sleeping");
    const late = play(asleep, SLEEP - STEP_MS, using);
    expect(late.player).toEqual(asleep.player);
    const awake = play(late, STEP_MS, using);
    expect(awake.time).toMatchObject({ day: 2, hour: 7, elapsedMs: 0 });
    return awake.player;
  }

  it.each(["hostel", "westRooms"] as const)(
    "takes food and alcohol for the hours slept in the %s and brings rest",
    (place) => {
      const player = sleep({ food: 80, rest: 20, alcohol: 60 }, 10, place);
      expectValues({ player }, 80 - 22, 20 + 55, 60 - 55);
    },
  );

  it("takes only the hours slept of a part of the night", () => {
    const night = { food: 80, rest: 20, alcohol: 60 };
    const player = sleep(night, 10, "hostel", [2, NIGHT_HOUR / 2]);
    expectValues({ player }, 80 - 9, 20 + 22.5, 60 - 22.5);
  });

  it("leaves food below the remainder as it is after a short sleep", () => {
    expect(sleep({ food: 4 }, 10, "hostel", [6, 0]).food).toBe(4);
  });

  it("lets the alcohol run out, but no value rise above full", () => {
    const player = sleep({ food: 80, rest: 70, alcohol: 40 });
    expectValues({ player }, 58, 100, 0);
  });

  it.each([
    ["more than the night and the remainder take", 40, 18],
    ["less than the night takes", 15, 10],
    ["less than both together", 30, 10],
    ["just the remainder", 10, 10],
    ["less than the remainder", 4, 4],
    ["nothing", 0, 0],
  ])("leaves of food that is %s", (_, food, left) => {
    expect(sleep({ food }).food).toBeCloseTo(left, 8);
  });

  it("can leave no food if the remainder is configured as 0", () => {
    expect(sleep({ food: 15 }, 0).food).toBe(0);
  });
});

describe("isDrunk", () => {
  it.each([
    [0, false],
    [9.9, false],
    [10, false],
    [10.001, true],
    [100, true],
  ])("with %d percent of alcohol above a level of 10 is %s", (alcohol, is) => {
    expect(isDrunk({ ...gameAt(12).player, alcohol }, testConfig)).toBe(is);
  });
});

describe("a drunk character", () => {
  /** Plays the same actions; nothing runs down here. */
  function route(
    alcohol: number,
    x: number,
    all: readonly Actions[],
    coin = x + 30,
  ) {
    const random = seededRandom();
    const start = gameAt(12, { alcohol }, undefined, 0, testConfig);
    let state: GameState = {
      ...start,
      items: [{ id: 100, kind: "coin", x: coin }],
      character: { ...start.character, x },
    };
    return all.map((actions) => {
      state = step(state, actions, testConfig, random);
      const { player, ...others } = state;
      return { ...others, moneyCents: player.moneyCents };
    });
  }
  const times = (steps: number, actions: Actions) =>
    Array.from({ length: steps }, () => actions);
  const right: Actions = { ...none, walk: "right" };
  const left: Actions = { ...none, walk: "left" };
  const press = (key: "pickUp" | "enter"): Actions => ({
    ...none,
    presses: new Set([key]),
  });

  it("walks, stops, picks up and enters like a sober one", () => {
    // Until the coin is just within reach, and on to the door of the store that is open all night.
    const way = [
      ...times(40, right),
      ...times(10, none),
      press("pickUp"),
      ...times(70, none),
      ...times(60, right),
      ...times(20, left),
      press("enter"),
      ...times(100, none),
    ];
    const drunk = route(80, 874, way);
    expect(drunk).toEqual(route(0, 874, way));
    const last = drunk.at(-1);
    expect(last?.items).toEqual([]);
    expect(last?.character.activity.kind).toBe("inside");
  });
});

describe("the places where a drunk character acts", () => {
  const act = (alcohol: number, x: number, key: "pickUp" | "enter") => {
    const start = gameAt(12, { alcohol }, undefined, 0, testConfig);
    const state: GameState = {
      ...start,
      items: [{ id: 100, kind: "coin", x: 700 }],
      character: { ...start.character, x },
    };
    const actions = { ...none, presses: new Set([key]) };
    return step(state, actions, testConfig, seededRandom()).character.activity
      .kind;
  };

  it("end where they end for a sober one", () => {
    const { reachPixels } = testConfig.pickUp;
    const store = 914;
    expect(doorwayAt(store)?.place).toBe("allNightStore");
    let edge = store;
    while (doorwayAt(edge - 1)) {
      edge--;
    }
    for (const alcohol of [0, 80]) {
      expect(act(alcohol, 700 - reachPixels, "pickUp")).toBe("pickingUp");
      expect(act(alcohol, 699 - reachPixels, "pickUp")).toBe("standing");
      expect(act(alcohol, edge, "enter")).toBe("entering");
      expect(act(alcohol, edge - 1, "enter")).toBe("standing");
    }
  });
});

describe("the delivered configuration", () => {
  const delivered = checkConfig(
    JSON.parse(readFileSync("public/config.json", "utf8")),
  );
  const { daytimeHourSeconds, nightHourSeconds } = delivered.time;

  /** Lets hours pass on the street, from 7 am. */
  function wait(player: Partial<PlayerState>, hours: number): PlayerState {
    let ms = 0;
    for (let hour = 0; hour < hours; hour++) {
      const share = Math.min(hours - hour, 1);
      const isDay = isDaytime((MORNING + hour) % 24);
      ms += (isDay ? daytimeHourSeconds : nightHourSeconds) * 1000 * share;
    }
    const random = seededRandom();
    const start = startGame(delivered, random);
    let state = { ...start, player: { ...start.player, ...player } };
    // Only the time, so that the end of the game does not stop it.
    for (let passed = 0; passed < Math.round(ms); passed += STEP_MS) {
      state = stepTime(state, delivered, random, STEP_MS);
    }
    return state.player;
  }

  it("lets the food of the start last until the soup kitchen opens", () => {
    const { soupKitchen } = delivered;
    expect(wait({}, soupKitchen.opensAt - MORNING).food).toBeGreaterThan(0);
  });

  it("lets the rest of the start last until 8 pm", () => {
    expect(wait({}, 13).rest).toBeGreaterThan(0);
  });

  it("lets full food last 24 hours", () => {
    expect(wait({ food: 100 }, 23.9).food).toBeGreaterThan(0);
    expect(wait({ food: 100 }, 24).food).toBe(0);
  });

  it("lets full rest last a day, but not until 8 pm after a skipped night", () => {
    expect(wait({ rest: 100 }, 24).rest).toBeGreaterThan(0);
    expect(wait({ rest: 100 }, 36.9).rest).toBe(0);
  });

  it.each(["wineShop", "liquorStore", "bar"] as const)(
    "lets a drink from the %s wear off in five hours",
    (place) => {
      const start = startGame(delivered, seededRandom());
      const bottles = 0;
      const sober = { ...start, player: { ...start.player, bottles } };
      const alcohol = trade(place, sober, delivered)?.alcohol;
      expect(wait({ alcohol }, 4.9).alcohol).toBeGreaterThan(0);
      expect(wait({ alcohol }, 5).alcohol).toBe(0);
    },
  );

  it("makes drunk with any alcohol", () => {
    const { player } = startGame(delivered, seededRandom());
    expect(delivered.drunk.aboveAlcohol).toBe(0);
    expect(isDrunk({ ...player, alcohol: 0.001 }, delivered)).toBe(true);
    expect(isDrunk({ ...player, alcohol: 0 }, delivered)).toBe(false);
  });

  it("lets the remainder of a night last for an hour", () => {
    const food = delivered.sleep.foodLeft;
    expect(wait({ food }, 1).food).toBeGreaterThan(0);
  });
});
