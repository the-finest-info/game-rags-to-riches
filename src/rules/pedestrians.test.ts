import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import type { CharacterState, Direction } from "./character";
import { cities, type CityName } from "./cities";
import type { Enemy } from "./enemies";
import {
  type Actions,
  type GameState,
  type Random,
  startGame,
  step,
  STEP_MS,
} from "./game";
import { cityAt, distance, EDGE, JAIL_X, LINE_LENGTH, wrap } from "./map";
import {
  type Appearance,
  DEPTHS,
  type Look,
  type Pedestrian,
  stepPedestrians,
} from "./pedestrians";
import type { TimeState } from "./time";

const none: Actions = { walk: null, presses: new Set() };
const left: Actions = { walk: "left", presses: new Set() };
const right: Actions = { walk: "right", presses: new Set() };
const pickUp: Actions = { walk: null, presses: new Set(["pickUp"]) };

const allCities: readonly CityName[] = [
  "South City",
  "West City",
  "East City",
  "North City",
];

type CityGroup =
  | "southPedestrians"
  | "westPedestrians"
  | "eastPedestrians"
  | "northPedestrians";

const cityGroup: Readonly<Record<CityName, CityGroup>> = {
  "South City": "southPedestrians",
  "West City": "westPedestrians",
  "East City": "eastPedestrians",
  "North City": "northPedestrians",
};

const appearances: readonly Appearance[] = [
  "homeless",
  "blueCollar",
  "casual",
  "business",
  "nightlife",
  "punk",
];

function cityBounds(name: CityName): {
  readonly start: number;
  readonly end: number;
  readonly openLandMid: number;
} {
  let start = 0;
  for (const city of cities) {
    if (city.name === name) {
      return {
        start,
        end: start + city.length,
        openLandMid: start + city.length + city.openLand.length / 2,
      };
    }
    start += city.length + city.openLand.length;
  }
  throw new Error(`there is no ${name}`);
}

const at = (day: number, hour: number, elapsedMs = 0): TimeState => ({
  day,
  hour,
  elapsedMs,
  playedMs: 0,
});

function look(overrides: Partial<Look> = {}): Look {
  return {
    appearance: "casual",
    city: "South City",
    sex: "woman",
    outfit: 0,
    hairStyle: 0,
    beardStyle: 0,
    hatStyle: 0,
    isBearded: false,
    hasHelmet: false,
    skin: 0.5,
    hair: 0.5,
    top: 0.5,
    bottom: 0.5,
    ...overrides,
  };
}

function pedestrian(
  x: number,
  facing: Direction = "right",
  overrides: Partial<Omit<Pedestrian, "x" | "facing">> = {},
): Pedestrian {
  return {
    x: wrap(x),
    facing,
    speedPixelsPerSecond: 50,
    depth: -6,
    tallerPixels: 0,
    look: look(),
    ...overrides,
  };
}

function withPerHour(
  city: CityName,
  perHour: readonly number[],
  base: Config = config,
): Config {
  const group = cityGroup[city];
  return { ...base, [group]: { ...base[group], perHour } };
}

function withAllPerHour(count: number, base: Config = config): Config {
  const perHour = Array.from({ length: 24 }, () => count);
  return {
    ...base,
    southPedestrians: { ...base.southPedestrians, perHour },
    westPedestrians: { ...base.westPedestrians, perHour },
    eastPedestrians: { ...base.eastPedestrians, perHour },
    northPedestrians: { ...base.northPedestrians, perHour },
  };
}

function game({
  x = 2000,
  facing = "right" as Direction,
  activity = { kind: "standing" } as CharacterState["activity"],
  time = at(1, 12),
  pedestrians = [] as readonly Pedestrian[],
  enemies = [] as readonly Enemy[],
  items = [] as GameState["items"],
  using = config,
} = {}): GameState {
  const start = startGame(using, seededRandom());
  return {
    ...start,
    time,
    character: { x: wrap(x), facing, activity },
    items,
    enemies,
    pedestrians,
  };
}

function sequence(values: readonly number[]): {
  readonly random: Random;
  readonly calls: () => number;
} {
  let index = 0;
  return {
    random: () => {
      const value = values[index] ?? 0.5;
      index += 1;
      return value;
    },
    calls: () => index,
  };
}

const timed = { elapsedMs: 0, durationMs: 1000 };

describe("constants, startGame and immutability", () => {
  it("defines DEPTHS and starts a game with no pedestrians", () => {
    expect(DEPTHS).toEqual([-12, -6, 3, 6]);
    expect(startGame(config, seededRandom()).pedestrians).toEqual([]);
  });

  it("leaves the input state unchanged", () => {
    const busy = withAllPerHour(4, {
      ...config,
      pedestrians: { ...config.pedestrians, arrivalSeconds: 0.001 },
    });
    const state = game({ pedestrians: [pedestrian(2000, "right")] });
    const copy = structuredClone(state);
    stepPedestrians(state, busy, seededRandom(), STEP_MS);
    expect(state).toEqual(copy);
  });
});

describe("arrivals: limits, hours, cities, chance, sides and open land", () => {
  it.each(allCities)(
    "respects the perHour limit of %s for every hour 0..23, including 0 and 4, and takes no random at or above the limit",
    (name) => {
      const perHour = Array.from({ length: 24 }, (_, hour) => hour % 5);
      const fast = withPerHour(name, perHour, {
        ...config,
        pedestrians: { ...config.pedestrians, arrivalSeconds: 0.001 },
      });
      const x = cityBounds(name).start + 2000;

      for (let hour = 0; hour < 24; hour++) {
        const limit = perHour[hour];
        let state = game({ x, time: at(1, hour), using: fast });

        for (let i = 0; i < limit; i++) {
          state = stepPedestrians(state, fast, seededRandom(i + 1), STEP_MS);
        }
        expect(state.pedestrians, `${name} hour ${hour}`).toHaveLength(limit);

        const extra = sequence([0, 0]);
        const after = stepPedestrians(state, fast, extra.random, STEP_MS);
        expect(after.pedestrians, `${name} hour ${hour} extra`).toHaveLength(
          limit,
        );
        expect(extra.calls(), `${name} hour ${hour} calls`).toBe(0);
      }
    },
  );

  it("checks the arrival chance against stepMs / (arrivalSeconds * 1000) and consumes no second random on a miss", () => {
    const busy = withAllPerHour(4, {
      ...config,
      pedestrians: { ...config.pedestrians, arrivalSeconds: 1 },
    });
    const state = game({ x: 2000, using: busy });

    // Threshold for stepMs=10, arrivalSeconds=1 is 0.01: equal does not spawn.
    const miss = sequence([0.01, 0.1]);
    expect(stepPedestrians(state, busy, miss.random, 10).pedestrians).toEqual(
      [],
    );
    expect(miss.calls()).toBe(1);

    // Below threshold spawns from the left when the second random is below 0.5.
    const hitLeft = sequence([0.0099, 0.499]);
    const fromLeft = stepPedestrians(state, busy, hitLeft.random, 10);
    expect(fromLeft.pedestrians).toHaveLength(1);
    expect(fromLeft.pedestrians[0].x).toBeCloseTo(2000 - EDGE);
    expect(fromLeft.pedestrians[0].facing).toBe("right");

    // Second random >= 0.5 spawns from the right facing left.
    const hitRight = sequence([0.0099, 0.5]);
    const fromRight = stepPedestrians(state, busy, hitRight.random, 10);
    expect(fromRight.pedestrians).toHaveLength(1);
    expect(fromRight.pedestrians[0].x).toBeCloseTo(2000 + EDGE);
    expect(fromRight.pedestrians[0].facing).toBe("left");

    // Different stepMs and arrivalSeconds shift the threshold proportionally: 20 / 500 = 0.04.
    const faster = withAllPerHour(4, {
      ...config,
      pedestrians: { ...config.pedestrians, arrivalSeconds: 0.5 },
    });
    const missFast = sequence([0.04]);
    expect(
      stepPedestrians(state, faster, missFast.random, 20).pedestrians,
    ).toEqual([]);
    expect(missFast.calls()).toBe(1);

    const hitFast = sequence([0.039, 0.2]);
    expect(
      stepPedestrians(state, faster, hitFast.random, 20).pedestrians,
    ).toHaveLength(1);
  });

  it("takes no random on open land at both edges, and at one edge spawns only on the city side using that city's rules", () => {
    const busy = withAllPerHour(4, {
      ...config,
      pedestrians: { ...config.pedestrians, arrivalSeconds: 0.001 },
    });

    // Both edges on open land: no pedestrian, no random taken.
    const openMid = cityBounds("South City").openLandMid;
    expect(cityAt(openMid - EDGE)).toBeUndefined();
    expect(cityAt(openMid + EDGE)).toBeUndefined();
    const openRolls = sequence([0, 0]);
    expect(
      stepPedestrians(
        game({ x: openMid, using: busy }),
        busy,
        openRolls.random,
        STEP_MS,
      ).pedestrians,
    ).toEqual([]);
    expect(openRolls.calls()).toBe(0);

    // Near x = 0 in South City: left (-EDGE) wraps into North City's open land, right (+EDGE) is South City.
    const nearStart = game({ x: 50, using: busy });
    expect(cityAt(50 - EDGE)).toBeUndefined();
    expect(cityAt(50 + EDGE)?.name).toBe("South City");

    const pickOpen = sequence([0.0, 0.2]);
    expect(
      stepPedestrians(nearStart, busy, pickOpen.random, STEP_MS).pedestrians,
    ).toEqual([]);
    expect(pickOpen.calls()).toBe(2);

    const pickCity = sequence([0.0, 0.8]);
    const entered = stepPedestrians(nearStart, busy, pickCity.random, STEP_MS);
    expect(entered.pedestrians).toHaveLength(1);
    expect(entered.pedestrians[0].x).toBeCloseTo(50 + EDGE);
    expect(entered.pedestrians[0].facing).toBe("left");
    expect(entered.pedestrians[0].look.city).toBe("South City");

    // Character stands on open land just outside West City: right edge (+EDGE) lies in West City.
    const westStart = cityBounds("West City").start;
    const beforeWest = westStart - 50;
    expect(cityAt(beforeWest)).toBeUndefined();
    expect(cityAt(beforeWest - EDGE)).toBeUndefined();
    expect(cityAt(beforeWest + EDGE)?.name).toBe("West City");

    const onlyWest = withPerHour(
      "West City",
      Array.from({ length: 24 }, () => 2),
      {
        ...config,
        pedestrians: { ...config.pedestrians, arrivalSeconds: 0.001 },
      },
    );
    const fromWest = stepPedestrians(
      game({ x: beforeWest, using: onlyWest }),
      onlyWest,
      sequence([0.0, 0.7]).random,
      STEP_MS,
    );
    expect(fromWest.pedestrians).toHaveLength(1);
    expect(fromWest.pedestrians[0].x).toBeCloseTo(beforeWest + EDGE);
    expect(fromWest.pedestrians[0].look.city).toBe("West City");

    // Same spot when West City allows 0 (even if South City allows 4): neither edge is open -> 0 randoms.
    const onlySouth = withPerHour(
      "South City",
      Array.from({ length: 24 }, () => 4),
      {
        ...config,
        pedestrians: { ...config.pedestrians, arrivalSeconds: 0.001 },
      },
    );
    const westClosed = sequence([0.0, 0.7]);
    expect(
      stepPedestrians(
        game({ x: beforeWest, using: onlySouth }),
        onlySouth,
        westClosed.random,
        STEP_MS,
      ).pedestrians,
    ).toEqual([]);
    expect(westClosed.calls()).toBe(0);
  });

  it("wraps the spawn position across the end of the line", () => {
    // Character stands on North open land near LINE_LENGTH so +EDGE wraps into South City.
    const nearEnd = LINE_LENGTH - 50;
    expect(cityAt(nearEnd + EDGE)?.name).toBe("South City");
    const busy = withAllPerHour(4, {
      ...config,
      pedestrians: { ...config.pedestrians, arrivalSeconds: 0.001 },
    });
    const after = stepPedestrians(
      game({ x: nearEnd, using: busy }),
      busy,
      sequence([0.0, 0.8]).random,
      STEP_MS,
    );
    expect(after.pedestrians).toHaveLength(1);
    expect(after.pedestrians[0].x).toBeCloseTo(wrap(nearEnd + EDGE));
    expect(after.pedestrians[0].look.city).toBe("South City");
  });

  it("does not remove existing pedestrians when the limit falls, and spawns no more until below it", () => {
    const perHour = Array.from({ length: 24 }, (_, hour) =>
      hour === 19 ? 4 : 1,
    );
    const falling = withPerHour("South City", perHour, {
      ...config,
      pedestrians: { ...config.pedestrians, arrivalSeconds: 0.001 },
    });
    const crowd = [
      pedestrian(1980, "right"),
      pedestrian(2000, "left"),
      pedestrian(2020, "right"),
    ];
    const beforeDrop = game({
      x: 2000,
      time: at(1, 19, falling.time.daytimeHourSeconds * 1000 - STEP_MS),
      pedestrians: crowd,
      using: falling,
    });
    const afterDrop = step(beforeDrop, none, falling, seededRandom());
    expect(afterDrop.time.hour).toBe(20);
    expect(afterDrop.pedestrians).toHaveLength(3);

    const rolls = sequence([0.0, 0.1]);
    const next = stepPedestrians(afterDrop, falling, rolls.random, STEP_MS);
    expect(next.pedestrians).toHaveLength(3);
    expect(rolls.calls()).toBe(0);
  });
});

describe("movement, removal and street visibility", () => {
  it("moves pedestrians in both directions at their constant speed, by day and night, across the end of the line and over open land", () => {
    const day = game({
      x: 2000,
      time: at(1, 12),
      pedestrians: [
        pedestrian(1960, "right", { speedPixelsPerSecond: 30 }),
        pedestrian(2040, "left", { speedPixelsPerSecond: 70 }),
      ],
    });
    const afterDay = stepPedestrians(day, config, seededRandom(), 100);
    expect(afterDay.pedestrians[0].x).toBeCloseTo(1963);
    expect(afterDay.pedestrians[1].x).toBeCloseTo(2033);

    const night = { ...day, time: at(1, 22) };
    const afterNight = stepPedestrians(night, config, seededRandom(), 100);
    expect(afterNight.pedestrians[0].x).toBeCloseTo(1963);
    expect(afterNight.pedestrians[1].x).toBeCloseTo(2033);

    // Across the end of the line in both directions.
    const acrossRight = stepPedestrians(
      game({
        x: 10,
        pedestrians: [
          pedestrian(LINE_LENGTH - 0.2, "right", { speedPixelsPerSecond: 50 }),
        ],
      }),
      config,
      seededRandom(),
      STEP_MS,
    );
    expect(acrossRight.pedestrians[0].x).toBeCloseTo(0.3);

    const acrossLeft = stepPedestrians(
      game({
        x: LINE_LENGTH - 10,
        pedestrians: [pedestrian(0.2, "left", { speedPixelsPerSecond: 50 })],
      }),
      config,
      seededRandom(),
      STEP_MS,
    );
    expect(acrossLeft.pedestrians[0].x).toBeCloseTo(LINE_LENGTH - 0.3);

    // Across open land.
    const openMid = cityBounds("South City").openLandMid;
    const onOpen = stepPedestrians(
      game({
        x: openMid,
        pedestrians: [
          pedestrian(openMid, "right", { speedPixelsPerSecond: 40 }),
        ],
      }),
      config,
      seededRandom(),
      100,
    );
    expect(onOpen.pedestrians).toHaveLength(1);
    expect(onOpen.pedestrians[0].x).toBeCloseTo(openMid + 4);
  });

  it("removes a pedestrian at the first step it is farther than EDGE, and keeps one at exact EDGE", () => {
    // Moves to exact distance EDGE (2000 + 176): kept.
    const exact = stepPedestrians(
      game({
        x: 2000,
        pedestrians: [
          pedestrian(2000 + EDGE - 0.5, "right", { speedPixelsPerSecond: 50 }),
        ],
      }),
      config,
      seededRandom(),
      STEP_MS,
    );
    expect(exact.pedestrians).toHaveLength(1);
    expect(exact.pedestrians[0].x).toBeCloseTo(2000 + EDGE);

    // One more step moves it past EDGE: removed immediately.
    const pastRight = stepPedestrians(exact, config, seededRandom(), STEP_MS);
    expect(pastRight.pedestrians).toEqual([]);

    // Same on the left side and across the end of the line.
    const pastLeft = stepPedestrians(
      game({
        x: 20,
        pedestrians: [
          pedestrian(wrap(20 - EDGE + 0.1), "left", {
            speedPixelsPerSecond: 50,
          }),
        ],
      }),
      config,
      seededRandom(),
      STEP_MS,
    );
    expect(pastLeft.pedestrians).toEqual([]);
  });

  it("moves pedestrians independently beside a walking character, including overtaking and being outrun", () => {
    const start = game({
      x: 2000,
      pedestrians: [
        // Slower than character (50), nearly at left edge: outrun and removed on first step.
        pedestrian(2000 - EDGE + 0.1, "right", { speedPixelsPerSecond: 25 }),
        // Faster than character (50), behind: gains 25 px/s.
        pedestrian(1990, "right", { speedPixelsPerSecond: 75 }),
        // Walking left ahead of character: closes at 100 px/s.
        pedestrian(2050, "left", { speedPixelsPerSecond: 50 }),
      ],
    });
    const afterOne = step(start, right, config, seededRandom());
    expect(afterOne.character.x).toBeCloseTo(2000.5);
    expect(afterOne.pedestrians).toHaveLength(2);
    expect(afterOne.pedestrians[0].x).toBeCloseTo(1990.75);
    expect(afterOne.pedestrians[1].x).toBeCloseTo(2049.5);
    expect(
      distance(afterOne.character.x, afterOne.pedestrians[0].x),
    ).toBeCloseTo(-9.75);
  });

  it("never changes anything about a pedestrian except its position", () => {
    const initial = pedestrian(cityBounds("South City").end - 5, "right", {
      speedPixelsPerSecond: 62.5,
      depth: 3,
      tallerPixels: -2,
      look: look({
        appearance: "nightlife",
        city: "South City",
        sex: "man",
        outfit: 0,
        hairStyle: 0,
        beardStyle: 0,
        hatStyle: 0,
        isBearded: true,
        hasHelmet: false,
        skin: 0.2,
        hair: 0.7,
        top: 0.3,
        bottom: 0.9,
      }),
    });
    let state = game({
      x: cityBounds("South City").end - 5,
      time: at(1, 19, config.time.daytimeHourSeconds * 1000 - 50),
      pedestrians: [initial],
    });
    for (let i = 0; i < 40; i++) {
      state = step(state, right, config, seededRandom(i + 1));
    }
    expect(state.time.hour).toBe(20);
    expect(cityAt(state.pedestrians[0].x)).toBeUndefined();
    const { x: _, ...kept } = state.pedestrians[0];
    const { x: _initialX, ...expected } = initial;
    void _;
    void _initialX;
    expect(kept).toEqual(expected);
  });

  it.each<readonly [CharacterState["activity"], boolean]>([
    [{ kind: "standing" }, true],
    [{ kind: "walking" }, true],
    [{ kind: "pickingUp", ...timed, itemId: 1 }, true],
    [{ kind: "entering", ...timed, place: "allNightStore" }, true],
    [
      {
        kind: "inside",
        ...timed,
        place: "allNightStore",
        traded: false,
        refusal: null,
      },
      true,
    ],
    [{ kind: "buying", ...timed }, true],
    [{ kind: "boarding", ...timed, to: "West City" }, true],
    [{ kind: "jailed", ...timed }, true],
    [{ kind: "riding", ...timed, to: "West City" }, false],
    [{ kind: "sleeping", ...timed, restPerHour: 5 }, false],
    [{ kind: "reading", place: "petrol" }, false],
    [{ kind: "banking", amount: 5, walk: null }, false],
    [{ kind: "working", ...timed, job: "washCars" }, false],
  ])(
    "activity %j keeps and spawns pedestrians only when street is visible (%s)",
    (activity, visible) => {
      const busy = withAllPerHour(4, {
        ...config,
        pedestrians: { ...config.pedestrians, arrivalSeconds: 0.001 },
      });
      const existing = pedestrian(2000, "right", { speedPixelsPerSecond: 50 });
      const state = game({
        x: 2000,
        activity,
        pedestrians: [existing],
        using: busy,
      });
      const rolls = sequence([0.0, 0.2]);
      const after = stepPedestrians(state, busy, rolls.random, STEP_MS);

      if (visible) {
        expect(after.pedestrians).toHaveLength(2);
        expect(after.pedestrians[0].x).toBeCloseTo(2000.5);
        expect(rolls.calls()).toBeGreaterThan(0);
      } else {
        expect(after.pedestrians).toEqual([]);
        expect(rolls.calls()).toBe(0);
      }
    },
  );

  it("does not step or spawn pedestrians after the game has ended, and clears distant ones on jail teleport", () => {
    const busy = withAllPerHour(4, {
      ...config,
      pedestrians: { ...config.pedestrians, arrivalSeconds: 0.001 },
    });
    const ended: GameState = {
      ...game({
        x: 2000,
        pedestrians: [pedestrian(2000, "right")],
        using: busy,
      }),
      player: {
        ...startGame(busy, seededRandom()).player,
        food: 0,
        alcohol: 0,
      },
    };
    const afterEnd = step(ended, none, busy, seededRandom());
    expect(afterEnd.pedestrians).toEqual(ended.pedestrians);

    // Police catch the player in North City and bring them to JAIL_X in South City.
    const northX = cityBounds("North City").start + 1000;
    const caught: GameState = {
      ...game({
        x: northX,
        enemies: [
          {
            kind: "police",
            x: northX,
            facing: "left",
            mode: "chasing",
            chasedMs: 0,
            hasChased: true,
          },
        ],
        pedestrians: [
          pedestrian(northX - 20, "right", {
            look: look({ city: "North City" }),
          }),
        ],
      }),
      player: {
        ...startGame(config, seededRandom()).player,
        haircutUntilDay: 1,
      },
    };
    const jailed = step(caught, none, config, seededRandom());
    expect(jailed.character.x).toBe(JAIL_X);
    expect(jailed.character.activity.kind).toBe("jailed");
    expect(jailed.pedestrians).toEqual([]);
  });
});

describe("random attributes, shares and boundary settings", () => {
  function sample(
    city: CityName,
    count: number,
    custom: Config = config,
  ): Pedestrian[] {
    const fast = withPerHour(
      city,
      Array.from({ length: 24 }, () => 4),
      {
        ...custom,
        pedestrians: { ...custom.pedestrians, arrivalSeconds: 0.001 },
      },
    );
    const base = game({
      x: cityBounds(city).start + 2000,
      using: fast,
    });
    const random = seededRandom(1);
    const result: Pedestrian[] = [];
    for (let i = 0; i < count; i++) {
      const next = stepPedestrians(base, fast, random, STEP_MS);
      expect(next.pedestrians).toHaveLength(1);
      result.push(next.pedestrians[0]);
    }
    return result;
  }

  it("spreads speed, depth, height, sex, hair, beard, helmet and colours within their limits", () => {
    const people = sample("West City", 2000);

    const speeds = people.map((p) => p.speedPixelsPerSecond);
    expect(Math.min(...speeds)).toBeGreaterThanOrEqual(25);
    expect(Math.max(...speeds)).toBeLessThanOrEqual(75);
    expect(Math.min(...speeds)).toBeLessThan(27);
    expect(Math.max(...speeds)).toBeGreaterThan(73);
    expect(speeds.some((s) => s < config.walking.speedPixelsPerSecond)).toBe(
      true,
    );
    expect(speeds.some((s) => s > config.walking.speedPixelsPerSecond)).toBe(
      true,
    );

    for (const depth of DEPTHS) {
      const found = people.filter((p) => p.depth === depth).length;
      expect(found, `depth ${depth}`).toBeGreaterThan(350);
    }
    expect(people.every((p) => DEPTHS.includes(p.depth))).toBe(true);

    for (const p of people) {
      expect(Number.isInteger(p.tallerPixels)).toBe(true);
      expect(p.tallerPixels).toBeGreaterThanOrEqual(-4);
      expect(p.tallerPixels).toBeLessThanOrEqual(4);
    }
    for (let h = -4; h <= 4; h++) {
      expect(
        people.filter((p) => p.tallerPixels === h).length,
        `height ${h}`,
      ).toBeGreaterThan(120);
    }

    const women = people.filter((p) => p.look.sex === "woman");
    const men = people.filter((p) => p.look.sex === "man");
    expect(women.length).toBeGreaterThan(500);
    expect(men.length).toBeGreaterThan(500);

    // No woman has a beard; men occur both with and without one.
    expect(women.some((p) => p.look.isBearded)).toBe(false);
    expect(men.some((p) => p.look.isBearded)).toBe(true);
    expect(men.some((p) => !p.look.isBearded)).toBe(true);

    // Only blue-collar pedestrians can have a helmet; both values occur.
    const blueCollar = people.filter((p) => p.look.appearance === "blueCollar");
    const others = people.filter((p) => p.look.appearance !== "blueCollar");
    expect(others.some((p) => p.look.hasHelmet)).toBe(false);
    expect(blueCollar.some((p) => p.look.hasHelmet)).toBe(true);
    expect(blueCollar.some((p) => !p.look.hasHelmet)).toBe(true);

    for (const channel of ["skin", "hair", "top", "bottom"] as const) {
      const values = people.map((p) => p.look[channel]);
      expect(Math.min(...values), channel).toBeGreaterThanOrEqual(0);
      expect(Math.max(...values), channel).toBeLessThan(1);
      expect(Math.min(...values), channel).toBeLessThan(0.05);
      expect(Math.max(...values), channel).toBeGreaterThan(0.95);
    }
  });

  it("follows the configured appearance shares of each city", () => {
    for (const city of ["South City", "North City"] as const) {
      const people = sample(city, 2000);
      const group = config[cityGroup[city]];
      for (const appearance of appearances) {
        const count = people.filter(
          (p) => p.look.appearance === appearance,
        ).length;
        const percent = (count / people.length) * 100;
        expect(
          Math.abs(percent - group[appearance]),
          `${city} ${appearance}: ${percent.toFixed(1)}% vs ${group[appearance]}%`,
        ).toBeLessThan(5);
        expect(count, `${city} ${appearance}`).toBeGreaterThan(0);
      }
    }
  });

  it("respects a 0% share, heightPixels 0 and equal speed limits", () => {
    const restricted: Config = {
      ...config,
      pedestrians: {
        arrivalSeconds: 0.001,
        slowestPixelsPerSecond: 42,
        fastestPixelsPerSecond: 42,
        heightPixels: 0,
      },
      southPedestrians: {
        perHour: Array.from({ length: 24 }, () => 4),
        homeless: 0,
        blueCollar: 50,
        casual: 0,
        business: 50,
        nightlife: 0,
        punk: 0,
      },
    };
    const people = sample("South City", 200, restricted);
    // Also check with random always returning 0 (boundary of cumulative share 0%).
    const atZero = stepPedestrians(
      game({ x: 2000, using: restricted }),
      restricted,
      () => 0,
      STEP_MS,
    ).pedestrians[0];

    for (const p of [...people, atZero]) {
      expect(p.speedPixelsPerSecond).toBe(42);
      expect(Object.is(p.tallerPixels, 0)).toBe(true);
      expect(["blueCollar", "business"]).toContain(p.look.appearance);
    }
  });
});

describe("independence from the rest of the game", () => {
  it("plays identically with and without pedestrians when items and enemies are on the street", () => {
    const withPeds = withPerHour(
      "South City",
      Array.from({ length: 24 }, () => 4),
      {
        ...config,
        pedestrians: { ...config.pedestrians, arrivalSeconds: 0.05 },
      },
    );
    const withoutPeds = withPerHour(
      "South City",
      Array.from({ length: 24 }, () => 0),
      config,
    );

    const start = game({
      x: 2000,
      time: at(1, 12),
      items: [{ id: 1, kind: "coin", x: 2005 }],
      enemies: [
        {
          kind: "robber",
          x: 1940,
          facing: "right",
          mode: "chasing",
          chasedMs: 0,
          hasChased: true,
        },
        {
          kind: "police",
          x: 2080,
          facing: "left",
          mode: "leaving",
          chasedMs: 0,
          hasChased: true,
        },
      ],
    });

    let stateWith = start;
    let stateWithout = start;
    const randWith = seededRandom(7);
    const randWithout = seededRandom(7);
    let sawPedestrians = false;

    for (let i = 0; i < 200; i++) {
      const actions = i === 0 ? pickUp : i < 120 ? right : left;
      stateWith = step(stateWith, actions, withPeds, randWith);
      stateWithout = step(stateWithout, actions, withoutPeds, randWithout);
      if (stateWith.pedestrians.length > 0) {
        sawPedestrians = true;
      }
      expect({ ...stateWith, pedestrians: [] }).toEqual(stateWithout);
    }
    expect(sawPedestrians).toBe(true);
    expect(stateWithout.pedestrians).toEqual([]);
  });
});
