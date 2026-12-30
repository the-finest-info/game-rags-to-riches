import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import type { CharacterState, Direction } from "./character";
import { cities, type CityName, type DoorwayKind } from "./cities";
import {
  CATCH_PIXELS,
  type Enemy,
  type EnemyKind,
  isExposed,
  isWanted,
  sendEnemies,
  stepEnemies,
} from "./enemies";
import {
  type Actions,
  type GameState,
  type PlayerState,
  type Random,
  startGame,
  step,
  STEP_MS,
} from "./game";
import { cityAt, distance, doorwayAt, EDGE, LINE_LENGTH, wrap } from "./map";
import { isOver, isWon } from "./survival";
import type { TimeState } from "./time";

const ENTER = (config.doorway.enterDurationSeconds * 1000) / STEP_MS;
const INSIDE = (config.doorway.insideDurationSeconds * 1000) / STEP_MS;
const PICK_UP_HALF = (config.pickUp.durationSeconds * 1000) / (2 * STEP_MS);
const BUY = (config.subway.purchaseDurationSeconds * 1000) / STEP_MS;
const WORK = (config.work.durationSeconds * 1000) / STEP_MS;
const SLEEP = (config.sleep.durationSeconds * 1000) / STEP_MS;

const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };
const pickUp: Actions = { walk: null, presses: new Set(["pickUp"]) };
const left: Actions = { walk: "left", presses: new Set() };
const right: Actions = { walk: "right", presses: new Set() };
const newGame: Actions = { walk: null, presses: new Set(["newGame"]) };

const MONDAY = 1;

const at = (day: number, hour: number, elapsedMs = 0): TimeState => ({
  day,
  hour,
  elapsedMs,
  playedMs: 0,
});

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

function doorOf(place: DoorwayKind): number {
  let cityStart = 0;
  for (const { buildings, length, openLand } of cities) {
    for (const { x, doorway } of buildings) {
      if (doorway?.place === place) {
        const position = cityStart + x + doorway.x + doorway.width / 2;
        expect(doorwayAt(position)?.place).toBe(place);
        return position;
      }
    }
    cityStart += length + openLand.length;
  }
  throw new Error(`there is no ${place}`);
}

function stationOf(name: CityName): {
  readonly windowX: number;
  readonly openDoorX: number;
} {
  const { start } = cityBounds(name);
  const city = cities.find((candidate) => candidate.name === name);
  if (!city) {
    throw new Error(`there is no ${name}`);
  }
  const door = city.station.doors.find(({ to }) => to !== name);
  if (!door) {
    throw new Error(`no open door in ${name}`);
  }
  return {
    windowX: start + city.station.x + city.station.window.x + 10,
    openDoorX: start + city.station.x + door.x + door.width / 2,
  };
}

function enemy(
  kind: EnemyKind,
  x: number,
  facing: Direction = "right",
  mode: Enemy["mode"] = "chasing",
  chasedMs = 0,
): Enemy {
  return { kind, x: wrap(x), facing, mode, chasedMs };
}

function game({
  x = 2000,
  facing = "right" as Direction,
  activity = { kind: "standing" } as CharacterState["activity"],
  time = at(MONDAY, 12),
  player = {} as Partial<PlayerState>,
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
    player: {
      ...start.player,
      moneyCents: 1200,
      bankCents: 5000,
      bottles: 2,
      tickets: 2,
      bones: 2,
      food: 80,
      rest: 80,
      alcohol: 0,
      haircutUntilDay: 10,
      ...player,
    },
    enemies,
  };
}

function play(
  state: GameState,
  actions: Actions,
  steps = 1,
  using = config,
  random: Random = seededRandom(),
): GameState {
  for (let i = 0; i < steps; i++) {
    state = step(state, actions, using, random);
  }
  return state;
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

function withChances(
  chances: Partial<
    Record<EnemyKind, { readonly day: number; readonly night: number }>
  >,
  base: Config = config,
): Config {
  return {
    ...base,
    robber: {
      ...base.robber,
      dayChancePercent: chances.robber?.day ?? base.robber.dayChancePercent,
      nightChancePercent:
        chances.robber?.night ?? base.robber.nightChancePercent,
    },
    police: {
      ...base.police,
      dayChancePercent: chances.police?.day ?? base.police.dayChancePercent,
      nightChancePercent:
        chances.police?.night ?? base.police.nightChancePercent,
    },
    taxCollector: {
      ...base.taxCollector,
      dayChancePercent:
        chances.taxCollector?.day ?? base.taxCollector.dayChancePercent,
      nightChancePercent:
        chances.taxCollector?.night ?? base.taxCollector.nightChancePercent,
    },
  };
}

const timed = { elapsedMs: 0, durationMs: 1000 };

describe("constants, startGame, isExposed and isWanted", () => {
  it("defines CATCH_PIXELS and EDGE and starts a game with no enemies", () => {
    expect(CATCH_PIXELS).toBe(8);
    expect(EDGE).toBe(176);
    expect(startGame(config, seededRandom()).enemies).toEqual([]);
  });

  it.each<readonly [CharacterState["activity"], boolean]>([
    [{ kind: "standing" }, true],
    [{ kind: "walking" }, true],
    [{ kind: "pickingUp", ...timed, itemId: 1 }, true],
    [{ kind: "buying", ...timed }, true],
    [{ kind: "entering", ...timed, place: "allNightStore" }, false],
    [
      { kind: "inside", ...timed, place: "allNightStore", traded: false },
      false,
    ],
    [{ kind: "sleeping", ...timed, restPerHour: 5 }, false],
    [{ kind: "reading", place: "petrol" }, false],
    [{ kind: "banking", amount: 5, walk: null }, false],
    [{ kind: "working", ...timed, job: "washCars" }, false],
    [{ kind: "boarding", ...timed, to: "West City" }, false],
    [{ kind: "riding", ...timed, to: "West City" }, false],
    [{ kind: "jailed", ...timed }, false],
  ])("isExposed for %j is %s", (activity, expected) => {
    expect(isExposed(activity)).toBe(expected);
  });

  it.each<CityName>(["South City", "West City", "East City", "North City"])(
    "evaluates isWanted regardless of city or open land (%s)",
    (name) => {
      const { start, openLandMid } = cityBounds(name);
      for (const x of [start + 1000, openLandMid]) {
        const wanted = game({
          x,
          player: { moneyCents: 100, bankCents: 5000, haircutUntilDay: 1 },
        });
        expect(isWanted("police", wanted)).toBe(true);
        expect(isWanted("robber", wanted)).toBe(true);
        expect(isWanted("taxCollector", wanted)).toBe(true);

        const safe = game({
          x,
          player: { moneyCents: 0, bankCents: 5000, haircutUntilDay: 5 },
        });
        expect(isWanted("police", safe)).toBe(false);
        expect(isWanted("robber", safe)).toBe(false);
        expect(isWanted("taxCollector", safe)).toBe(false);
      }
    },
  );
});

describe("sendEnemies and hour changes", () => {
  const allAlways = withChances({
    police: { day: 100, night: 100 },
    robber: { day: 100, night: 100 },
    taxCollector: { day: 100, night: 100 },
  });

  it("sends in police-robber-taxCollector order, skips robber when police appear, and consumes no random at 0%", () => {
    const northX = cityBounds("North City").start + 1000;
    const state = game({
      x: northX,
      time: at(MONDAY, 12),
      player: { moneyCents: 100, haircutUntilDay: 1 },
    });

    // Chance 0 takes no random number at all.
    const zeroRoll = sequence([]);
    expect(sendEnemies(state, config, zeroRoll.random).enemies).toEqual([]);
    expect(zeroRoll.calls()).toBe(0);

    // Police is first; when police appear in this call, robber is skipped (takes no random), taxCollector appears.
    const withPolice = sequence([0.999, 0.49, 0.999, 0.5]);
    const sentWithPolice = sendEnemies(state, allAlways, withPolice.random);
    expect(withPolice.calls()).toBe(4);
    expect(sentWithPolice.enemies).toEqual([
      enemy("police", northX - EDGE, "right", "chasing", 0),
      enemy("taxCollector", northX + EDGE, "left", "chasing", 0),
    ]);

    // Without police, robber and taxCollector both appear in order.
    const noPolice = withChances({
      robber: { day: 100, night: 100 },
      taxCollector: { day: 100, night: 100 },
    });
    const thieves = sequence([0.999, 0.49, 0.999, 0.5]);
    const sentThieves = sendEnemies(state, noPolice, thieves.random);
    expect(thieves.calls()).toBe(4);
    expect(sentThieves.enemies).toEqual([
      enemy("robber", northX - EDGE, "right", "chasing", 0),
      enemy("taxCollector", northX + EDGE, "left", "chasing", 0),
    ]);
  });

  it("sends taxCollector in North City only, and robber/taxCollector only with cash", () => {
    const noPolice = withChances({
      robber: { day: 100, night: 100 },
      taxCollector: { day: 100, night: 100 },
    });
    for (const name of ["South City", "West City", "East City"] as const) {
      const state = game({
        x: cityBounds(name).start + 1000,
        player: { moneyCents: 100 },
      });
      expect(
        sendEnemies(state, noPolice, sequence([0.0, 0.1]).random).enemies.map(
          ({ kind }) => kind,
        ),
        name,
      ).toEqual(["robber"]);
    }

    const brokeNorth = game({
      x: cityBounds("North City").start + 1000,
      player: { moneyCents: 0, bankCents: 5000 },
    });
    expect(
      sendEnemies(brokeNorth, noPolice, sequence([]).random).enemies,
    ).toEqual([]);
  });

  it("sends police even with a haircut from both sides as leaving, harmless on touch, and gone at the other end", () => {
    const policeAlways = withChances({ police: { day: 100, night: 100 } });
    const shaven = game({
      x: 2000,
      player: { moneyCents: 500, haircutUntilDay: 5 },
    });

    const fromLeft = sendEnemies(
      shaven,
      policeAlways,
      sequence([0.0, 0.2]).random,
    );
    expect(fromLeft.enemies).toEqual([
      enemy("police", 2000 - EDGE, "right", "leaving", 0),
    ]);

    const fromRight = sendEnemies(
      shaven,
      policeAlways,
      sequence([0.0, 0.8]).random,
    );
    expect(fromRight.enemies).toEqual([
      enemy("police", 2000 + EDGE, "left", "leaving", 0),
    ]);

    // Walks right through the picture, touches the character harmlessly, and disappears past +EDGE.
    // Distance from -176 to 0 at 55 px/s is 320 steps; to +176 is 640 steps.
    const atCharacter = play(fromLeft, none, 320);
    expect(atCharacter.character.activity).toEqual({ kind: "standing" });
    expect(atCharacter.character.x).toBe(2000);
    expect(atCharacter.news.items).toEqual([]);
    expect(atCharacter.enemies).toHaveLength(1);
    expect(Math.abs(atCharacter.enemies[0].x - 2000)).toBeLessThan(1);

    const passed = play(atCharacter, none, 330);
    expect(passed.character.activity).toEqual({ kind: "standing" });
    expect(passed.enemies).toEqual([]);
  });

  it("does not send a robber while police are already on the street, even with a haircut", () => {
    const robberAlways = withChances({ robber: { day: 100, night: 100 } });
    for (const mode of ["chasing", "passing", "leaving"] as const) {
      const state = game({
        x: 2000,
        player: {
          moneyCents: 500,
          haircutUntilDay: mode === "leaving" ? 5 : 1,
        },
        enemies: [enemy("police", 2050, "left", mode)],
      });
      const rolls = sequence([]);
      expect(
        sendEnemies(state, robberAlways, rolls.random).enemies,
        mode,
      ).toEqual(state.enemies);
      expect(rolls.calls()).toBe(0);
    }
  });

  it("checks day vs night chances after the hour that has begun, including 7 am and 8 pm", () => {
    const dayOnly = withChances({
      robber: { day: 100, night: 0 },
      police: { day: 0, night: 100 },
    });

    // 19 -> 20 crosses into night: police (night 100) sent, robber (night 0) not sent.
    const beforeNight = game({
      x: 2000,
      time: at(MONDAY, 19, config.time.daytimeHourSeconds * 1000 - STEP_MS),
      player: { moneyCents: 500, haircutUntilDay: 1 },
      using: dayOnly,
    });
    const atNight = play(
      beforeNight,
      none,
      1,
      dayOnly,
      sequence([0.5, 0.8]).random,
    );
    expect(atNight.time).toMatchObject({ day: MONDAY, hour: 20, elapsedMs: 0 });
    expect(atNight.enemies.map(({ kind }) => kind)).toEqual(["police"]);

    // 6 -> 7 crosses into daytime: robber (day 100) sent, police (day 0) not sent.
    const beforeMorning = game({
      x: 2000,
      time: at(MONDAY, 6, config.time.nightHourSeconds * 1000 - STEP_MS),
      player: { moneyCents: 500, haircutUntilDay: 1 },
      using: dayOnly,
    });
    const atMorning = play(
      beforeMorning,
      none,
      1,
      dayOnly,
      sequence([0.5, 0.2]).random,
    );
    expect(atMorning.time).toMatchObject({ day: 2, hour: 7, elapsedMs: 0 });
    expect(atMorning.enemies.map(({ kind }) => kind)).toEqual(["robber"]);
  });

  it("respects a partial chance and does not send a kind twice", () => {
    const quarter = withChances({ robber: { day: 25, night: 25 } });
    const state = game({ x: 2000, player: { moneyCents: 500 } });

    expect(
      sendEnemies(state, quarter, sequence([0.24, 0.1]).random).enemies,
    ).toHaveLength(1);
    expect(
      sendEnemies(state, quarter, sequence([0.26, 0.1]).random).enemies,
    ).toEqual([]);

    // Existing robber (even leaving) prevents a second robber.
    const robberAlways = withChances({ robber: { day: 100, night: 100 } });
    const withLeaving = game({
      x: 2000,
      player: { moneyCents: 500 },
      enemies: [enemy("robber", 2050, "right", "leaving", 20000)],
    });
    expect(
      sendEnemies(withLeaving, robberAlways, sequence([0.0, 0.0]).random)
        .enemies,
    ).toEqual(withLeaving.enemies);
  });

  it("flips the side when EDGE falls outside the character's city, including across the end of the line", () => {
    const robberAlways = withChances({ robber: { day: 100, night: 100 } });

    // Near x = 0 in South City: left (-EDGE) wraps into North City's open land -> flips to right.
    const nearLeft = game({ x: 50, player: { moneyCents: 100 } });
    const fromLeft = sendEnemies(
      nearLeft,
      robberAlways,
      sequence([0.0, 0.1]).random,
    );
    expect(fromLeft.enemies).toEqual([
      enemy("robber", 50 + EDGE, "left", "chasing", 0),
    ]);
    expect(cityAt(fromLeft.enemies[0].x)?.name).toBe("South City");

    // Near the right end of South City: right (+EDGE) falls into open land -> flips to left.
    const southEnd = cityBounds("South City").end;
    const nearRight = game({ x: southEnd - 50, player: { moneyCents: 100 } });
    const fromRight = sendEnemies(
      nearRight,
      robberAlways,
      sequence([0.0, 0.9]).random,
    );
    expect(fromRight.enemies).toEqual([
      enemy("robber", southEnd - 50 - EDGE, "right", "chasing", 0),
    ]);
    expect(cityAt(fromRight.enemies[0].x)?.name).toBe("South City");
  });

  it("does not send enemies in open land, while hidden, between hours, or during jumps of time", () => {
    const onOpenLand = game({
      x: cityBounds("South City").openLandMid,
      player: { moneyCents: 500, haircutUntilDay: 1 },
    });
    expect(
      sendEnemies(onOpenLand, allAlways, sequence([0.0, 0.1]).random).enemies,
    ).toEqual([]);

    const hiddenActivities: readonly CharacterState["activity"][] = [
      { kind: "entering", ...timed, place: "allNightStore" },
      { kind: "inside", ...timed, place: "allNightStore", traded: false },
      { kind: "boarding", ...timed, to: "West City" },
      { kind: "riding", ...timed, to: "West City" },
      { kind: "sleeping", ...timed, restPerHour: 5 },
      { kind: "reading", place: "petrol" },
      { kind: "banking", amount: 5, walk: null },
      { kind: "working", ...timed, job: "washCars" },
      { kind: "jailed", ...timed },
    ];
    for (const activity of hiddenActivities) {
      const hidden = game({
        x: 2000,
        activity,
        player: { moneyCents: 500, haircutUntilDay: 1 },
      });
      expect(
        sendEnemies(hidden, allAlways, sequence([0.0, 0.1]).random).enemies,
        activity.kind,
      ).toEqual([]);
    }

    // Mid-hour step sends nobody.
    const midHour = game({
      x: 2000,
      time: at(MONDAY, 12, 500),
      player: { moneyCents: 500, haircutUntilDay: 1 },
      using: allAlways,
    });
    expect(play(midHour, none, 1, allAlways).enemies).toEqual([]);

    // Sleep jump across night hours sends nobody.
    const sleeping = game({
      x: doorOf("hostel"),
      time: at(MONDAY, 22),
      activity: {
        kind: "sleeping",
        elapsedMs: 0,
        durationMs: allAlways.sleep.durationSeconds * 1000,
        restPerHour: 5,
      },
      player: { moneyCents: 500, haircutUntilDay: 1 },
      using: allAlways,
    });
    const awake = play(sleeping, none, SLEEP, allAlways);
    expect(awake.time).toMatchObject({ day: 2, hour: 7, elapsedMs: 0 });
    expect(awake.enemies).toEqual([]);

    // Work and school jumps send nobody.
    const working = game({
      x: doorOf("danceHall"),
      time: at(MONDAY, 10),
      activity: {
        kind: "working",
        job: "sweepFloors",
        elapsedMs: 0,
        durationMs: allAlways.work.durationSeconds * 1000,
      },
      player: { moneyCents: 500, haircutUntilDay: 1 },
      using: allAlways,
    });
    expect(play(working, none, WORK, allAlways).enemies).toEqual([]);

    const schooling = game({
      x: doorOf("highSchool"),
      time: at(MONDAY, 8),
      activity: {
        kind: "working",
        job: "highSchool",
        elapsedMs: 0,
        durationMs: allAlways.work.durationSeconds * 1000,
      },
      player: { moneyCents: 500, haircutUntilDay: 1 },
      using: allAlways,
    });
    expect(play(schooling, none, WORK, allAlways).enemies).toEqual([]);
  });

  it("sends enemies when a single step advances a full 24 hours to the same hour on the next day", () => {
    const fastDay = withChances(
      { robber: { day: 100, night: 100 } },
      {
        ...config,
        time: { daytimeHourSeconds: 0.00041, nightHourSeconds: 0.00041 },
      },
    );
    const start = game({
      x: 2000,
      time: at(MONDAY, 12, 0),
      player: { moneyCents: 500 },
      using: fastDay,
    });
    const after = play(start, none, 1, fastDay);
    expect(after.time.day).toBe(2);
    expect(after.time.hour).toBe(12);
    expect(after.enemies.map(({ kind }) => kind)).toEqual(["robber"]);
  });
});

describe("chasing, giving up, police vs robber, hiding and removal", () => {
  it("chases from both sides at the configured speed in daytime and night, and wraps across the end of the line", () => {
    const fromLeft = game({
      x: 2000,
      time: at(MONDAY, 12),
      enemies: [enemy("robber", 1900, "left", "chasing")],
    });
    const dayAfter = play(fromLeft, none, 100);
    expect(dayAfter.enemies[0].facing).toBe("right");
    expect(dayAfter.enemies[0].x).toBeCloseTo(1955, 5);
    expect(dayAfter.enemies[0].chasedMs).toBe(1000);
    expect(dayAfter.time).toMatchObject({
      day: MONDAY,
      hour: 12,
      elapsedMs: 1000,
    });

    // Same speed at night even though night hours pass faster.
    const fromRightNight = game({
      x: 2000,
      time: at(MONDAY, 22),
      enemies: [enemy("robber", 2100, "right", "chasing")],
    });
    const nightAfter = play(fromRightNight, none, 100);
    expect(nightAfter.enemies[0].facing).toBe("left");
    expect(nightAfter.enemies[0].x).toBeCloseTo(2045, 5);
    expect(nightAfter.time).toMatchObject({
      day: MONDAY,
      hour: 22,
      elapsedMs: 1000,
    });

    // Chases right across LINE_LENGTH -> 0 into South City.
    const acrossEnd = game({
      x: 30,
      enemies: [enemy("robber", LINE_LENGTH - 35, "left", "chasing")],
    });
    const wrapped = play(acrossEnd, none, 100);
    expect(wrapped.enemies[0].facing).toBe("right");
    expect(wrapped.enemies[0].x).toBeCloseTo(20, 5);
  });

  it("keeps chasing when the character leaves the city into open land", () => {
    const southEnd = cityBounds("South City").end;
    for (const kind of ["police", "robber"] as const) {
      const atBorder = game({
        x: southEnd - 0.2,
        player: { moneyCents: 1000, haircutUntilDay: 1 },
        enemies: [enemy(kind, southEnd - 60, "right", "chasing")],
      });
      const inOpenLand = play(atBorder, right, 10);
      expect(cityAt(inOpenLand.character.x)).toBeUndefined();
      expect(inOpenLand.enemies[0].mode, kind).toBe("chasing");
      expect(inOpenLand.enemies[0].facing, kind).toBe("right");
      expect(inOpenLand.enemies[0].x, kind).toBeGreaterThan(southEnd - 60);
    }

    // Tax collector also keeps chasing after leaving North City into open land.
    const northEnd = cityBounds("North City").end;
    const leavingNorth = game({
      x: northEnd - 0.2,
      player: { moneyCents: 1000 },
      enemies: [enemy("taxCollector", northEnd - 60, "right", "chasing")],
    });
    const chasedInOpen = play(leavingNorth, right, 10);
    expect(cityAt(chasedInOpen.character.x)).toBeUndefined();
    expect(chasedInOpen.enemies[0].mode).toBe("chasing");
    expect(chasedInOpen.enemies[0].facing).toBe("right");
  });

  it.each<EnemyKind>(["robber", "taxCollector", "police"])(
    "gives up after the configured chaseSeconds of %s, turns away and stays harmless",
    (kind) => {
      const chaseMs = config[kind].chaseSeconds * 1000;
      const chaseSteps = chaseMs / STEP_MS;
      const startX =
        kind === "taxCollector" ? cityBounds("North City").start + 1000 : 2000;
      // Enemy closes at 5 px/s: from 160 px away it stays > CATCH_PIXELS even after 30 s (10 px left).
      const start = game({
        x: startX,
        player: { moneyCents: 1200, haircutUntilDay: 1 },
        enemies: [enemy(kind, startX - 160, "right", "chasing", 0)],
      });
      const beforeEnd = play(start, right, chaseSteps - 1);
      expect(beforeEnd.enemies).toHaveLength(1);
      expect(beforeEnd.enemies[0].mode).toBe("chasing");
      expect(beforeEnd.enemies[0].chasedMs).toBe(chaseMs - STEP_MS);

      const gaveUp = play(beforeEnd, none, 1);
      expect(gaveUp.enemies).toHaveLength(1);
      expect(gaveUp.enemies[0].mode).toBe("leaving");
      expect(gaveUp.enemies[0].facing).toBe("left");
    },
  );

  it("stays harmless when leaving, keeps facing at distance 0, and removes any enemy past EDGE (also when outrun)", () => {
    // Walking right into a leaving robber does nothing.
    const closer = game({
      x: 2000,
      enemies: [enemy("robber", 1995, "left", "leaving", 20000)],
    });
    const untouched = play(closer, left, 5);
    expect(untouched.player.moneyCents).toBe(1200);
    expect(untouched.news.items).toEqual([]);

    // Walking out of picture removes a leaving enemy right after EDGE.
    const nearEdge = game({
      x: 2000,
      enemies: [enemy("robber", 2000 - EDGE + 0.2, "left", "leaving", 20000)],
    });
    expect(play(nearEdge, none, 1).enemies).toEqual([]);

    // A slower enemy that is outrun past EDGE is removed even while chasing.
    const slowRobber: Config = {
      ...config,
      robber: { ...config.robber, speedPixelsPerSecond: 40 },
    };
    const outrun = game({
      x: 2000,
      enemies: [enemy("robber", 2000 - EDGE + 0.05, "right", "chasing", 0)],
      using: slowRobber,
    });
    expect(play(outrun, right, 2, slowRobber).enemies).toEqual([]);

    // If distance is 0 when giving up, the enemy keeps its direction.
    const onTop = game({
      x: 2000,
      enemies: [
        enemy(
          "robber",
          2000,
          "left",
          "chasing",
          config.robber.chaseSeconds * 1000 - STEP_MS,
        ),
      ],
    });
    const keptFacing = stepEnemies(onTop, config, STEP_MS);
    expect(keptFacing.enemies[0].mode).toBe("leaving");
    expect(keptFacing.enemies[0].facing).toBe("left");
    expect(keptFacing.player.moneyCents).toBe(1200);
  });

  it("makes the robber run away from police in every mode, from both sides, with and without a haircut, while taxCollector does not care", () => {
    for (const robberMode of ["chasing", "passing", "leaving"] as const) {
      for (const [policeMode, haircutUntilDay] of [
        ["leaving", 5],
        ["chasing", 1],
        ["passing", 1],
      ] as const) {
        // Police to the left of robber -> robber flees right, even when right on top of the character.
        const policeLeft = game({
          x: 2000,
          player: { moneyCents: 1000, haircutUntilDay },
          enemies: [
            enemy("police", 1900, "right", policeMode),
            enemy("robber", 2000, "left", robberMode),
          ],
        });
        const fledRight = stepEnemies(policeLeft, config, STEP_MS);
        const robberRight = fledRight.enemies.find(
          ({ kind }) => kind === "robber",
        );
        expect(robberRight?.mode, `${robberMode}/${policeMode} left`).toBe(
          "leaving",
        );
        expect(robberRight?.facing, `${robberMode}/${policeMode} left`).toBe(
          "right",
        );
        expect(fledRight.player.moneyCents).toBe(1000);

        // Police to the right of robber -> robber flees left.
        const policeRight = game({
          x: 2000,
          player: { moneyCents: 1000, haircutUntilDay },
          enemies: [
            enemy("police", 2100, "left", policeMode),
            enemy("robber", 2000, "right", robberMode),
          ],
        });
        const fledLeft = stepEnemies(policeRight, config, STEP_MS);
        const robberLeft = fledLeft.enemies.find(
          ({ kind }) => kind === "robber",
        );
        expect(robberLeft?.mode, `${robberMode}/${policeMode} right`).toBe(
          "leaving",
        );
        expect(robberLeft?.facing, `${robberMode}/${policeMode} right`).toBe(
          "left",
        );
        expect(fledLeft.player.moneyCents).toBe(1000);
      }
    }

    // At the exact same place as police, robber becomes leaving and keeps its direction.
    const sameSpot = game({
      x: 2000,
      player: { moneyCents: 1000, haircutUntilDay: 5 },
      enemies: [
        enemy("police", 1950, "right", "leaving"),
        enemy("robber", 1950, "left", "chasing"),
      ],
    });
    const kept = stepEnemies(sameSpot, config, STEP_MS);
    const robberKept = kept.enemies.find(({ kind }) => kind === "robber");
    expect(robberKept?.mode).toBe("leaving");
    expect(robberKept?.facing).toBe("left");

    // Across the end of the line: police at LINE_LENGTH - 10 is to the left of robber at 10 -> robber flees right.
    const acrossEnd = game({
      x: 50,
      player: { moneyCents: 1000, haircutUntilDay: 5 },
      enemies: [
        enemy("police", LINE_LENGTH - 10, "right", "leaving"),
        enemy("robber", 10, "left", "chasing"),
      ],
    });
    const fledWrap = stepEnemies(acrossEnd, config, STEP_MS);
    const wrappedRobber = fledWrap.enemies.find(
      ({ kind }) => kind === "robber",
    );
    expect(wrappedRobber?.mode).toBe("leaving");
    expect(wrappedRobber?.facing).toBe("right");

    // Tax collector ignores police and keeps chasing and catching.
    const northX = cityBounds("North City").start + 1000;
    const withTax = game({
      x: northX,
      player: { moneyCents: 1000, haircutUntilDay: 5 },
      enemies: [
        enemy("police", northX - 80, "right", "leaving"),
        enemy("taxCollector", northX - 5, "right", "chasing"),
      ],
    });
    const taxed = play(withTax, none, 1);
    expect(taxed.player.moneyCents).toBe(0);
    expect(taxed.news.items).toEqual([
      { kind: "robbed", by: "taxCollector", cents: 1000 },
    ]);
  });

  it("gives up when the player spends all cash or gets a haircut", () => {
    // Spending last cash at the ticket window turns a chasing robber away.
    const { windowX } = stationOf("South City");
    const atWindow = game({
      x: windowX,
      player: { moneyCents: config.subway.ticketPriceCents, tickets: 0 },
      enemies: [enemy("robber", windowX - 100, "right", "chasing")],
    });
    const bought = play(play(atWindow, enter, 1), none, BUY);
    expect(bought.player.moneyCents).toBe(0);
    expect(bought.player.tickets).toBe(1);
    expect(bought.enemies[0].mode).toBe("leaving");
    expect(bought.enemies[0].facing).toBe("left");

    // Spending last cash inside a shop turns a passing robber to leaving (keeping direction).
    const storeX = doorOf("allNightStore");
    const atStore = game({
      x: storeX,
      player: { moneyCents: config.allNightStore.priceCents, bottles: 0 },
      enemies: [enemy("robber", storeX - 90, "right", "chasing")],
    });
    const insideStore = play(play(atStore, enter, 1), none, ENTER);
    expect(insideStore.player.moneyCents).toBe(0);
    expect(insideStore.enemies[0].mode).toBe("leaving");
    expect(insideStore.enemies[0].facing).toBe("right");

    // Getting a haircut inside the barber turns a passing policeman to leaving (keeping direction).
    const barberX = doorOf("barber");
    const atBarber = game({
      x: barberX,
      player: { moneyCents: config.barber.priceCents, haircutUntilDay: 1 },
      enemies: [enemy("police", barberX - 90, "right", "chasing")],
    });
    const shaven = play(play(atBarber, enter, 1), none, ENTER);
    expect(shaven.player.haircutUntilDay).toBeGreaterThan(1);
    expect(shaven.enemies[0].mode).toBe("leaving");
    expect(shaven.enemies[0].facing).toBe("right");
  });

  it("hides in an open shop: enemy passes without turning, safe if passed, caught if out too early", () => {
    const storeX = doorOf("allNightStore");
    // 1 step to start entering + ENTER (100) + INSIDE (200) = 301 steps = 3.01 s -> robber walks 165.55 px.
    const safeStart = game({
      x: storeX,
      player: { moneyCents: 500, bottles: 0 },
      enemies: [enemy("robber", storeX - 80, "right", "chasing")],
    });
    const entered = play(safeStart, enter, 1);
    expect(entered.character.activity.kind).toBe("entering");
    expect(entered.enemies[0].mode).toBe("passing");
    expect(entered.enemies[0].facing).toBe("right");

    const cameOutSafe = play(entered, none, ENTER + INSIDE);
    expect(cameOutSafe.character.activity.kind).toBe("standing");
    expect(cameOutSafe.enemies[0].mode).toBe("passing");
    expect(cameOutSafe.enemies[0].facing).toBe("right");
    expect(cameOutSafe.enemies[0].x).toBeCloseTo(storeX - 80 + 165.55, 4);
    expect(cameOutSafe.player.moneyCents).toBe(
      500 - config.allNightStore.priceCents,
    );

    // Keeps walking past EDGE and is removed.
    const gone = play(cameOutSafe, none, 200);
    expect(gone.enemies).toEqual([]);

    // Coming out too early: robber started 165 px away, arrives at door on exit step and catches!
    const earlyStart = game({
      x: storeX,
      player: { moneyCents: 500, bottles: 0 },
      enemies: [enemy("robber", storeX - 165, "right", "chasing")],
    });
    const caughtOnExit = play(play(earlyStart, enter, 1), none, ENTER + INSIDE);
    expect(caughtOnExit.player.moneyCents).toBe(0);
    expect(caughtOnExit.news.items).toEqual([
      {
        kind: "robbed",
        by: "robber",
        cents: 500 - config.allNightStore.priceCents,
      },
    ]);
  });

  it("passes in its direction although the character moves to the middle of the doorway", () => {
    const middle = doorOf("allNightStore");
    // The robber is between the character and the middle.
    const start = game({
      x: middle - 11,
      enemies: [enemy("robber", middle - 1, "left", "chasing")],
    });
    const entered = play(start, enter, 1);
    expect(entered.character.x).toBe(middle);
    expect(entered.enemies[0].mode).toBe("passing");
    expect(entered.enemies[0].facing).toBe("left");
    expect(entered.enemies[0].x).toBeLessThan(middle - 1);
  });

  it("hides in a station door, clears enemies when the street is not visible, and refuses closed shops", () => {
    const { openDoorX } = stationOf("South City");
    const atStation = game({
      x: openDoorX,
      player: { moneyCents: 500, tickets: 1 },
      enemies: [enemy("robber", openDoorX - 5, "right", "chasing")],
    });
    const boarding = play(atStation, enter, 1);
    expect(boarding.character.activity.kind).toBe("boarding");
    expect(boarding.player.moneyCents).toBe(500);
    expect(boarding.enemies[0].mode).toBe("passing");

    // Once riding begins, street is not visible and all enemies vanish.
    const riding = play(boarding, none, ENTER);
    expect(riding.character.activity.kind).toBe("riding");
    expect(riding.enemies).toEqual([]);

    // Every non-visible street activity removes all enemies.
    for (const activity of [
      { kind: "sleeping", ...timed, restPerHour: 5 },
      { kind: "reading", place: "petrol" },
      { kind: "banking", amount: 5, walk: null },
      { kind: "working", ...timed, job: "washCars" },
      { kind: "riding", ...timed, to: "West City" },
    ] as const) {
      const state = game({
        x: 2000,
        activity,
        enemies: [enemy("robber", 2020, "left", "chasing")],
      });
      expect(
        stepEnemies(state, config, STEP_MS).enemies,
        activity.kind,
      ).toEqual([]);
    }

    // Closed shop gives no shelter.
    const closedShopX = doorOf("foodShop");
    const atClosed = game({
      x: closedShopX,
      time: at(MONDAY, 20),
      player: { moneyCents: 500 },
      enemies: [enemy("robber", closedShopX - 5, "right", "chasing")],
    });
    const caughtAtClosed = play(atClosed, enter, 1);
    expect(caughtAtClosed.character.activity.kind).toBe("standing");
    expect(caughtAtClosed.player.moneyCents).toBe(0);
  });

  it("removes a passing enemy across the end of the line past EDGE", () => {
    const start = game({
      x: 20,
      enemies: [enemy("robber", 1, "left", "passing")],
    });
    // Crosses 0 into LINE_LENGTH - ... and eventually past EDGE.
    const crossed = play(start, none, 10);
    expect(crossed.enemies).toHaveLength(1);
    expect(crossed.enemies[0].x).toBeGreaterThan(LINE_LENGTH - 10);
    expect(
      Math.abs(distance(crossed.character.x, crossed.enemies[0].x)),
    ).toBeLessThanOrEqual(EDGE);

    const removed = play(crossed, none, 500);
    expect(removed.enemies).toEqual([]);
  });
});

describe("robber and tax collector catching", () => {
  it("catches at CATCH_PIXELS, takes only cash, keeps facing, tells news, and lets character walk on", () => {
    // Just outside CATCH_PIXELS after moving: not caught.
    const safe = game({
      x: 2000,
      player: { moneyCents: 1200 },
      enemies: [enemy("robber", 2000 - CATCH_PIXELS - 1, "right", "chasing")],
    });
    const notYet = play(safe, none, 1);
    expect(notYet.player.moneyCents).toBe(1200);

    // Within CATCH_PIXELS: caught!
    const base = game({
      x: cityBounds("North City").start + 1000,
      player: {
        moneyCents: 1234,
        bankCents: 50000,
        bottles: 3,
        tickets: 2,
        bones: 4,
      },
      enemies: [
        enemy(
          "taxCollector",
          cityBounds("North City").start + 1000 + CATCH_PIXELS,
          "left",
          "chasing",
        ),
      ],
    });
    const withSalary: GameState = {
      ...base,
      player: {
        ...base.player,
        career: { ...base.player.career, job: "packer", salaryCents: 5000 },
      },
    };
    const robbed = play(withSalary, none, 1);
    expect(robbed.player.moneyCents).toBe(0);
    expect(robbed.player.bankCents).toBe(50000);
    expect(robbed.player.bottles).toBe(3);
    expect(robbed.player.tickets).toBe(2);
    expect(robbed.player.bones).toBe(4);
    expect(robbed.player.career.salaryCents).toBe(5000);
    expect(robbed.news.items).toEqual([
      { kind: "robbed", by: "taxCollector", cents: 1234 },
    ]);
    expect(robbed.enemies[0].mode).toBe("leaving");
    expect(robbed.enemies[0].facing).toBe("left");
    expect(robbed.character.activity).toEqual({ kind: "standing" });

    // Character can walk on immediately on the next step.
    const walked = play(robbed, right, 1);
    expect(walked.character.activity).toEqual({ kind: "walking" });
    expect(walked.character.x).toBeGreaterThan(robbed.character.x);
  });

  it("catches while walking, picking up (before and after halfway) and buying a ticket", () => {
    // Walking.
    const walking = game({
      x: 2000,
      activity: { kind: "walking" },
      enemies: [enemy("robber", 2005, "left", "chasing")],
    });
    const caughtWalking = play(walking, right, 1);
    expect(caughtWalking.player.moneyCents).toBe(0);
    expect(caughtWalking.character.activity).toEqual({ kind: "standing" });

    // Picking up BEFORE halfway: item stays on street.
    const beforeHalf = game({
      x: 2000,
      player: { moneyCents: 200, bottles: 0 },
      items: [{ id: 7, kind: "banknote", x: 2000 }],
      enemies: [enemy("robber", 1985, "right", "chasing")],
    });
    const startedPick = play(beforeHalf, pickUp, 1);
    expect(startedPick.character.activity.kind).toBe("pickingUp");
    const caughtEarly = play(startedPick, none, 15);
    expect(caughtEarly.character.activity).toEqual({ kind: "standing" });
    expect(caughtEarly.player.moneyCents).toBe(0);
    expect(caughtEarly.items).toEqual([{ id: 7, kind: "banknote", x: 2000 }]);
    expect(caughtEarly.news.items).toEqual([
      { kind: "robbed", by: "robber", cents: 200 },
    ]);

    // Picking up AFTER halfway: bottle already handed over stays, cash stolen.
    const afterHalf = game({
      x: 2000,
      player: { moneyCents: 200, bottles: 0 },
      items: [{ id: 8, kind: "bottle", x: 2000 }],
      enemies: [enemy("robber", 1972, "right", "chasing")],
    });
    const startedBottle = play(afterHalf, pickUp, 1);
    const caughtLate = play(startedBottle, none, PICK_UP_HALF + 10);
    expect(caughtLate.character.activity).toEqual({ kind: "standing" });
    expect(caughtLate.player.moneyCents).toBe(0);
    expect(caughtLate.player.bottles).toBe(1);
    expect(caughtLate.items).toEqual([]);

    // Money that is handed over already is taken as well.
    const banknote = game({
      x: 2000,
      player: { moneyCents: 200 },
      items: [{ id: 9, kind: "banknote", x: 2000 }],
      enemies: [enemy("robber", 1972, "right", "chasing")],
    });
    const caughtRich = play(play(banknote, pickUp, 1), none, PICK_UP_HALF + 10);
    expect(caughtRich.player.moneyCents).toBe(0);
    expect(caughtRich.items).toEqual([]);
    expect(caughtRich.news.items).toEqual([
      {
        kind: "robbed",
        by: "robber",
        cents: 200 + config.items.banknoteCents,
      },
    ]);

    // Buying a ticket: ticket is not bought and all cash is taken.
    const { windowX } = stationOf("South City");
    const atWindow = game({
      x: windowX,
      player: { moneyCents: 500, tickets: 0 },
      enemies: [enemy("robber", windowX - 18, "right", "chasing")],
    });
    const buying = play(atWindow, enter, 1);
    expect(buying.character.activity.kind).toBe("buying");
    const caughtBuying = play(buying, none, 25);
    expect(caughtBuying.character.activity).toEqual({ kind: "standing" });
    expect(caughtBuying.player.moneyCents).toBe(0);
    expect(caughtBuying.player.tickets).toBe(0);
    expect(caughtBuying.news.items).toEqual([
      { kind: "robbed", by: "robber", cents: 500 },
    ]);
  });

  it("handles two enemies catching in one step in list order", () => {
    const northX = cityBounds("North City").start + 1000;

    // Robber then taxCollector: only robber catches; taxCollector sees 0 cash.
    const twoThieves = game({
      x: northX,
      player: { moneyCents: 500 },
      enemies: [
        enemy("robber", northX - 2, "right", "chasing"),
        enemy("taxCollector", northX + 2, "left", "chasing"),
      ],
    });
    const afterThieves = play(twoThieves, none, 1);
    expect(afterThieves.player.moneyCents).toBe(0);
    expect(afterThieves.news.items).toEqual([
      { kind: "robbed", by: "robber", cents: 500 },
    ]);
    expect(afterThieves.enemies[0].mode).toBe("leaving");

    // TaxCollector then police: taxCollector takes cash, then police jails character.
    const taxThenPolice = game({
      x: northX,
      player: { moneyCents: 500, haircutUntilDay: 1 },
      enemies: [
        enemy("taxCollector", northX - 2, "right", "chasing"),
        enemy("police", northX + 2, "left", "chasing"),
      ],
    });
    const bothCaught = play(taxThenPolice, none, 1);
    expect(bothCaught.player.moneyCents).toBe(0);
    expect(bothCaught.character.activity.kind).toBe("jailed");
    expect(bothCaught.enemies).toEqual([]);
    expect(bothCaught.news.items).toEqual([
      { kind: "robbed", by: "taxCollector", cents: 500 },
      { kind: "jailed" },
    ]);

    // Police then taxCollector: police jails first and stops catching, so cash is saved!
    const policeThenTax = game({
      x: northX,
      player: { moneyCents: 500, haircutUntilDay: 1 },
      enemies: [
        enemy("police", northX - 2, "right", "chasing"),
        enemy("taxCollector", northX + 2, "left", "chasing"),
      ],
    });
    const savedByPolice = play(policeThenTax, none, 1);
    expect(savedByPolice.player.moneyCents).toBe(500);
    expect(savedByPolice.character.activity.kind).toBe("jailed");
    expect(savedByPolice.enemies).toEqual([]);
    expect(savedByPolice.news.items).toEqual([{ kind: "jailed" }]);

    // Robber then police: robber flees from police before catching, so only police jails with cash kept.
    const robberThenPolice = game({
      x: 2000,
      player: { moneyCents: 500, haircutUntilDay: 1 },
      enemies: [
        enemy("robber", 1998, "right", "chasing"),
        enemy("police", 2002, "left", "chasing"),
      ],
    });
    const robberFled = play(robberThenPolice, none, 1);
    expect(robberFled.player.moneyCents).toBe(500);
    expect(robberFled.character.activity.kind).toBe("jailed");
    expect(robberFled.enemies).toEqual([]);
    expect(robberFled.news.items).toEqual([{ kind: "jailed" }]);
  });

  it("does not catch after game over or victory, and clears enemies on a new game", () => {
    const draining: Config = {
      ...config,
      runDown: {
        fullFoodHours: 10,
        fullRestHours: 1e300,
        fullAlcoholHours: 1e300,
      },
    };
    const dying = game({
      x: 2000,
      player: { moneyCents: 500, food: 0.005, rest: 80, alcohol: 0 },
      enemies: [enemy("robber", 2000, "right", "chasing")],
      using: draining,
    });
    const dead = play(dying, none, 1, draining);
    expect(isOver(dead)).toBe(true);
    expect(dead.player.moneyCents).toBe(500);
    expect(dead.news.items).toEqual([]);

    // Winning on the same step (by interest at 7 am) prevents robbery.
    const winConfig: Config = {
      ...config,
      bank: { ...config.bank, interestPercent: 10 },
      goal: { moneyCents: 11500 },
    };
    const winning = game({
      x: 2000,
      time: at(MONDAY, 6, config.time.nightHourSeconds * 1000 - STEP_MS),
      player: { moneyCents: 500, bankCents: 10000 },
      enemies: [enemy("robber", 2000, "right", "chasing")],
      using: winConfig,
    });
    const won = play(winning, none, 1, winConfig);
    expect(isWon(won, winConfig)).toBe(true);
    expect(won.player.moneyCents).toBe(500);
    expect(won.news.items).toEqual([]);

    // Starting a new game removes enemies.
    const restarted = step(dead, newGame, draining, seededRandom());
    expect(restarted.enemies).toEqual([]);
  });
});
