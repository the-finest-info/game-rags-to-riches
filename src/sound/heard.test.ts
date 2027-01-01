import { describe, expect, it } from "vitest";
import type { CharacterState } from "../rules/character";
import { type BuildingId, cities } from "../rules/cities";
import { type GameState, startGame } from "../rules/game";
import type { Refusal } from "../rules/jobs";
import { LINE_LENGTH, VIEW_WIDTH } from "../rules/map";
import type { Pedestrian } from "../rules/pedestrians";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { loopsOf, soundsBetween } from "./heard";

const HALF = VIEW_WIDTH / 2;

function baseState(): GameState {
  return startGame(config, seededRandom());
}

function withActivity(
  state: GameState,
  activity: CharacterState["activity"],
): GameState {
  return { ...state, character: { ...state.character, activity } };
}

function lostState(state: GameState): GameState {
  return {
    ...state,
    player: { ...state.player, food: 0, alcohol: 0 },
  };
}

function wonState(state: GameState): GameState {
  return {
    ...state,
    player: { ...state.player, moneyCents: config.goal.moneyCents },
  };
}

function buildingMiddle(id: BuildingId): number {
  let cityStart = 0;
  for (const city of cities) {
    for (const building of city.buildings) {
      if (building.id === id) {
        return cityStart + building.x + building.width / 2;
      }
    }
    cityStart += city.length + city.openLand.length;
  }
  throw new Error(`no building ${id}`);
}

function makePedestrian(x: number): Pedestrian {
  return {
    x,
    facing: "right",
    speedPixelsPerSecond: 40,
    depth: 0,
    tallerPixels: 0,
    look: {
      appearance: "casual",
      city: "South City",
      sex: "woman",
      isBearded: false,
      hasHelmet: false,
      outfit: 0,
      hairStyle: 0,
      beardStyle: 0,
      hatStyle: 0,
      skin: 0,
      hair: 0,
      top: 0,
      bottom: 0,
    },
  };
}

describe("loopsOf", () => {
  it("has steps at share 1 while walking", () => {
    const walking = withActivity(baseState(), { kind: "walking" });
    expect(loopsOf(walking, config).get("steps")).toBe(1);
  });

  it("has no steps when not walking", () => {
    const activities: readonly CharacterState["activity"][] = [
      { kind: "standing" },
      { kind: "pickingUp", elapsedMs: 0, durationMs: 600, itemId: null },
      { kind: "entering", elapsedMs: 0, durationMs: 1000, place: "foodShop" },
      {
        kind: "inside",
        elapsedMs: 0,
        durationMs: 2000,
        place: "foodShop",
        traded: false,
        refusal: null,
      },
      { kind: "boarding", elapsedMs: 0, durationMs: 1000, to: "West City" },
      { kind: "riding", elapsedMs: 0, durationMs: 1500, to: "West City" },
      { kind: "buying", elapsedMs: 0, durationMs: 1000 },
      { kind: "sleeping", elapsedMs: 0, durationMs: 2000, restPerHour: 5 },
      { kind: "reading", place: "petrol" },
      { kind: "working", job: "packer", elapsedMs: 0, durationMs: 2000 },
      { kind: "banking", amount: 5, walk: null },
      { kind: "jailed", elapsedMs: 0, durationMs: 5000 },
    ];
    for (const activity of activities) {
      expect(
        loopsOf(withActivity(baseState(), activity), config).has("steps"),
      ).toBe(false);
    }
  });

  it("plays dog-angry while entering or inside the junkyard without a trade, and not otherwise", () => {
    const enteringJunk = withActivity(baseState(), {
      kind: "entering",
      elapsedMs: 0,
      durationMs: 1000,
      place: "junkyard",
    });
    expect(loopsOf(enteringJunk, config).get("dog-angry")).toBe(1);

    const insideNoTrade = withActivity(baseState(), {
      kind: "inside",
      elapsedMs: 0,
      durationMs: 2000,
      place: "junkyard",
      traded: false,
      refusal: null,
    });
    expect(loopsOf(insideNoTrade, config).get("dog-angry")).toBe(1);

    const insideTraded = withActivity(baseState(), {
      kind: "inside",
      elapsedMs: 0,
      durationMs: 2000,
      place: "junkyard",
      traded: true,
      refusal: null,
    });
    expect(loopsOf(insideTraded, config).has("dog-angry")).toBe(false);

    const otherPlace = withActivity(baseState(), {
      kind: "entering",
      elapsedMs: 0,
      durationMs: 1000,
      place: "foodShop",
    });
    expect(loopsOf(otherPlace, config).has("dog-angry")).toBe(false);
  });

  it("plays subway only while riding, with no street sounds", () => {
    const riding = withActivity(
      {
        ...baseState(),
        pedestrians: [makePedestrian(baseState().character.x)],
      },
      { kind: "riding", elapsedMs: 0, durationMs: 1500, to: "West City" },
    );
    expect(loopsOf(riding, config)).toEqual(new Map([["subway", 1]]));

    const boarding = withActivity(baseState(), {
      kind: "boarding",
      elapsedMs: 0,
      durationMs: 1000,
      to: "West City",
    });
    expect(loopsOf(boarding, config).has("subway")).toBe(false);
  });

  it("scales murmur and pedestrian-steps for 0 to 4 visible pedestrians in a city", () => {
    const base = baseState();
    const x = base.character.x;

    expect(loopsOf(base, config).has("murmur")).toBe(false);
    expect(loopsOf(base, config).has("pedestrian-steps")).toBe(false);

    for (const count of [1, 2, 3, 4]) {
      const pedestrians = Array.from({ length: count }, (_, i) =>
        makePedestrian(x + i * 10),
      );
      const loops = loopsOf({ ...base, pedestrians }, config);
      expect(loops.get("murmur"), `${count}`).toBe(count / 4);
      expect(loops.get("pedestrian-steps"), `${count}`).toBe(count / 4);
    }

    // Exactly at VIEW_WIDTH / 2 counts; just beyond does not.
    const atEdge = {
      ...base,
      pedestrians: [makePedestrian(x + HALF), makePedestrian(x - HALF)],
    };
    expect(loopsOf(atEdge, config).get("murmur")).toBe(0.5);

    const beyondEdge = {
      ...base,
      pedestrians: [
        makePedestrian(x + HALF + 0.1),
        makePedestrian(x - HALF - 0.1),
      ],
    };
    expect(loopsOf(beyondEdge, config).has("murmur")).toBe(false);

    // Across the end of the line.
    const nearStart: GameState = {
      ...base,
      character: { ...base.character, x: 10 },
      pedestrians: [
        makePedestrian(LINE_LENGTH - (HALF - 10)),
        makePedestrian(LINE_LENGTH - (HALF - 10) - 1),
      ],
    };
    expect(loopsOf(nearStart, config).get("murmur")).toBe(0.25);

    // On open land: wind, no murmur or pedestrian-steps.
    const openX = cities[0].length + 50;
    const onOpen: GameState = {
      ...base,
      character: { ...base.character, x: openX },
      pedestrians: [makePedestrian(openX)],
    };
    expect(loopsOf(onOpen, config).has("murmur")).toBe(false);
    expect(loopsOf(onOpen, config).has("pedestrian-steps")).toBe(false);

    // Street not visible: neither heard.
    const hidden = withActivity(
      { ...base, pedestrians: [makePedestrian(x)] },
      { kind: "sleeping", elapsedMs: 0, durationMs: 2000, restPerHour: 5 },
    );
    expect(loopsOf(hidden, config).has("murmur")).toBe(false);
    expect(loopsOf(hidden, config).has("pedestrian-steps")).toBe(false);
  });

  it("plays wind at the first and last pixel of open land and not inside cities or when hidden", () => {
    const start = cities[0].length;
    const last = start + cities[0].openLand.length - 1;
    const at = (
      x: number,
      activity: CharacterState["activity"] = { kind: "standing" },
    ) =>
      loopsOf(
        {
          ...baseState(),
          character: { ...baseState().character, x, activity },
        },
        config,
      ).get("wind");

    expect(at(start - 1)).toBeUndefined();
    expect(at(start)).toBe(1);
    expect(at(last)).toBe(1);
    expect(at(last + 1)).toBeUndefined();
    expect(at(start, { kind: "reading", place: "petrol" })).toBeUndefined();
  });

  it("plays bar while owlBar is in the picture and open, and music-hall at any hour", () => {
    const barX = buildingMiddle("owlBar");
    const { opensAt, closesAt } = config.bar;
    const barAt = (x: number, hour: number, hidden = false) =>
      loopsOf(
        {
          ...baseState(),
          time: { ...baseState().time, hour },
          character: {
            ...baseState().character,
            x,
            activity: hidden
              ? {
                  kind: "sleeping",
                  elapsedMs: 0,
                  durationMs: 2000,
                  restPerHour: 5,
                }
              : { kind: "standing" },
          },
        },
        config,
      ).get("bar");

    expect(barAt(barX, (opensAt + 23) % 24)).toBeUndefined();
    expect(barAt(barX, opensAt)).toBe(1);
    expect(barAt(barX, (closesAt + 23) % 24)).toBe(1);
    expect(barAt(barX, closesAt)).toBeUndefined();
    expect(barAt(barX + 400, opensAt)).toBeUndefined();
    expect(barAt(barX, opensAt, true)).toBeUndefined();

    const musicX = buildingMiddle("music");
    for (const hour of [0, 12, 22]) {
      const shown: GameState = {
        ...baseState(),
        time: { ...baseState().time, hour },
        character: { ...baseState().character, x: musicX },
      };
      expect(loopsOf(shown, config).get("music-hall"), `hour ${hour}`).toBe(1);
    }
    const farMusic: GameState = {
      ...baseState(),
      character: { ...baseState().character, x: musicX + 400 },
    };
    expect(loopsOf(farMusic, config).has("music-hall")).toBe(false);
    const hiddenMusic = withActivity(
      { ...baseState(), character: { ...baseState().character, x: musicX } },
      { kind: "banking", amount: 5, walk: null },
    );
    expect(loopsOf(hiddenMusic, config).has("music-hall")).toBe(false);
  });

  it("is empty once the game has ended, even with walking, pedestrians, wind or music hall", () => {
    const walking = withActivity(
      {
        ...baseState(),
        character: { ...baseState().character, x: buildingMiddle("music") },
        pedestrians: [makePedestrian(buildingMiddle("music"))],
      },
      { kind: "walking" },
    );
    expect(loopsOf(lostState(walking), config).size).toBe(0);
    expect(loopsOf(wonState(walking), config).size).toBe(0);
  });
});

describe("soundsBetween", () => {
  it("is empty without a state before, or if the state before had already ended", () => {
    const start = baseState();
    expect(soundsBetween(null, start, config)).toEqual([]);
    expect(soundsBetween(null, lostState(start), config)).toEqual([]);
    expect(soundsBetween(null, wonState(start), config)).toEqual([]);

    expect(soundsBetween(lostState(start), lostState(start), config)).toEqual(
      [],
    );
    expect(soundsBetween(wonState(start), wonState(start), config)).toEqual([]);
    expect(soundsBetween(lostState(start), start, config)).toEqual([]);
    expect(soundsBetween(wonState(start), start, config)).toEqual([]);
  });

  it("plays game-over or fanfare on game end, and nothing else even when leaving a door", () => {
    const before = withActivity(baseState(), {
      kind: "inside",
      elapsedMs: 1990,
      durationMs: 2000,
      place: "foodShop",
      traded: false,
      refusal: "noMoney",
    });
    expect(soundsBetween(before, lostState(baseState()), config)).toEqual([
      "game-over",
    ]);
    expect(soundsBetween(before, wonState(baseState()), config)).toEqual([
      "fanfare",
    ]);

    const aliveWithAlcohol: GameState = {
      ...baseState(),
      player: { ...baseState().player, food: 0, alcohol: 1 },
    };
    expect(soundsBetween(baseState(), aliveWithAlcohol, config)).toEqual([]);

    const almostWon: GameState = {
      ...baseState(),
      player: {
        ...baseState().player,
        moneyCents: config.goal.moneyCents - 1,
      },
    };
    expect(soundsBetween(baseState(), almostWon, config)).toEqual([]);
  });

  it("plays go-in when entering or boarding begins and not while continuing", () => {
    const standing = baseState();
    const entering = withActivity(standing, {
      kind: "entering",
      elapsedMs: 0,
      durationMs: 1000,
      place: "foodShop",
    });
    const enteringMore = withActivity(standing, {
      kind: "entering",
      elapsedMs: 10,
      durationMs: 1000,
      place: "foodShop",
    });
    expect(soundsBetween(standing, entering, config)).toEqual(["go-in"]);
    expect(soundsBetween(entering, enteringMore, config)).toEqual([]);

    const boarding = withActivity(standing, {
      kind: "boarding",
      elapsedMs: 0,
      durationMs: 1000,
      to: "West City",
    });
    const boardingMore = withActivity(standing, {
      kind: "boarding",
      elapsedMs: 10,
      durationMs: 1000,
      to: "West City",
    });
    expect(soundsBetween(standing, boarding, config)).toEqual(["go-in"]);
    expect(soundsBetween(boarding, boardingMore, config)).toEqual([]);
  });

  it("plays dog-happy once when becoming inside at the junkyard with a trade", () => {
    const entering = withActivity(baseState(), {
      kind: "entering",
      elapsedMs: 990,
      durationMs: 1000,
      place: "junkyard",
    });
    const traded = withActivity(baseState(), {
      kind: "inside",
      elapsedMs: 0,
      durationMs: 2000,
      place: "junkyard",
      traded: true,
      refusal: null,
    });
    const tradedMore = withActivity(baseState(), {
      kind: "inside",
      elapsedMs: 10,
      durationMs: 2000,
      place: "junkyard",
      traded: true,
      refusal: null,
    });
    const notTraded = withActivity(baseState(), {
      kind: "inside",
      elapsedMs: 0,
      durationMs: 2000,
      place: "junkyard",
      traded: false,
      refusal: null,
    });
    const otherShop = withActivity(baseState(), {
      kind: "inside",
      elapsedMs: 0,
      durationMs: 2000,
      place: "foodShop",
      traded: true,
      refusal: null,
    });

    expect(soundsBetween(entering, traded, config)).toEqual(["dog-happy"]);
    expect(soundsBetween(traded, tradedMore, config)).toEqual([]);
    expect(soundsBetween(entering, notTraded, config)).toEqual([]);
    expect(soundsBetween(entering, otherShop, config)).toEqual([]);
  });

  it("plays come-out when door activities end on the street, and not for buying, pickingUp or jail", () => {
    const standing = baseState();
    const walking = withActivity(standing, { kind: "walking" });
    const jailed = withActivity(standing, {
      kind: "jailed",
      elapsedMs: 0,
      durationMs: 5000,
    });

    const doorActivities: readonly CharacterState["activity"][] = [
      {
        kind: "inside",
        elapsedMs: 1990,
        durationMs: 2000,
        place: "foodShop",
        traded: true,
        refusal: null,
      },
      { kind: "banking", amount: 5, walk: null },
      { kind: "sleeping", elapsedMs: 1990, durationMs: 2000, restPerHour: 5 },
      { kind: "working", job: "packer", elapsedMs: 1990, durationMs: 2000 },
      { kind: "riding", elapsedMs: 1490, durationMs: 1500, to: "West City" },
    ];

    for (const activity of doorActivities) {
      const before = withActivity(standing, activity);
      expect(soundsBetween(before, standing, config), activity.kind).toEqual([
        "come-out",
      ]);
      expect(soundsBetween(before, walking, config), activity.kind).toEqual([
        "come-out",
      ]);
      expect(
        soundsBetween(before, jailed, config),
        `${activity.kind}->jail`,
      ).toEqual([]);
    }

    const nonDoor: readonly CharacterState["activity"][] = [
      { kind: "buying", elapsedMs: 990, durationMs: 1000 },
      { kind: "pickingUp", elapsedMs: 590, durationMs: 600, itemId: null },
      { kind: "jailed", elapsedMs: 4990, durationMs: 5000 },
    ];
    for (const activity of nonDoor) {
      expect(
        soundsBetween(withActivity(standing, activity), standing, config),
        activity.kind,
      ).toEqual([]);
    }
  });

  it("plays the refusal sound instead of come-out after inside or reading, and come-out for other reasons", () => {
    const street = baseState();

    // After inside: the three refusal sounds.
    for (const [refusal, expected] of [
      ["noMoney", "no-money"],
      ["drunk", "drunk"],
      ["noHaircut", "unshaved"],
    ] as const) {
      const before = withActivity(street, {
        kind: "inside",
        elapsedMs: 1990,
        durationMs: 2000,
        place: "foodShop",
        traded: false,
        refusal,
      });
      expect(soundsBetween(before, street, config), refusal).toEqual([
        expected,
      ]);
    }

    // After inside: other refusals play come-out.
    const otherRefusals: readonly Refusal[] = [
      "late",
      "noDiploma",
      "noDegree",
      "fewDays",
      "workedToday",
      "blocked",
      "learnedToday",
      "hasDiploma",
      "hasDegree",
    ];
    for (const refusal of otherRefusals) {
      const before = withActivity(street, {
        kind: "inside",
        elapsedMs: 1990,
        durationMs: 2000,
        place: "packer",
        traded: false,
        refusal,
      });
      expect(soundsBetween(before, street, config), refusal).toEqual([
        "come-out",
      ]);
    }

    // After reading an irregular job profile (petrol = washCars, open 12..17).
    const readingBase: GameState = {
      ...street,
      time: { ...street.time, hour: 13 },
      character: {
        ...street.character,
        activity: { kind: "reading", place: "petrol" },
      },
      player: { ...street.player, haircutUntilDay: 5, alcohol: 0 },
    };

    // No refusal -> come-out.
    expect(soundsBetween(readingBase, street, config)).toEqual(["come-out"]);

    // Starting work from reading -> no sound.
    const working = withActivity(readingBase, {
      kind: "working",
      job: "washCars",
      elapsedMs: 0,
      durationMs: 2000,
    });
    expect(soundsBetween(readingBase, working, config)).toEqual([]);

    // Unshaved (even if also drunk) -> unshaved.
    const readingUnshaved: GameState = {
      ...readingBase,
      player: {
        ...readingBase.player,
        haircutUntilDay: 0,
        alcohol: config.drunk.aboveAlcohol + 5,
      },
    };
    expect(soundsBetween(readingUnshaved, street, config)).toEqual([
      "unshaved",
    ]);

    // Drunk with haircut -> drunk.
    const readingDrunk: GameState = {
      ...readingBase,
      player: {
        ...readingBase.player,
        alcohol: config.drunk.aboveAlcohol + 5,
      },
    };
    expect(soundsBetween(readingDrunk, street, config)).toEqual(["drunk"]);

    // Late (ahead of unshaved) -> come-out.
    const readingLate: GameState = {
      ...readingUnshaved,
      time: { ...readingUnshaved.time, hour: 20 },
    };
    expect(soundsBetween(readingLate, street, config)).toEqual(["come-out"]);
  });
});
