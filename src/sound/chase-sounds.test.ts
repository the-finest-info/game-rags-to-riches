import { describe, expect, it } from "vitest";
import type { SoundName } from "../assets/sounds";
import type { Config } from "../config/config";
import { cities, type DoorwayKind } from "../rules/cities";
import type { Enemy, EnemyKind } from "../rules/enemies";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
  STEP_MS,
} from "../rules/game";
import { EDGE } from "../rules/map";
import { testConfig as baseConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { loopsOf, soundsBetween } from "./heard";

const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };
const right: Actions = { walk: "right", presses: new Set() };

function doorwayOf(place: DoorwayKind): number {
  let cityStart = 0;
  for (const city of cities) {
    for (const { x, doorway } of city.buildings) {
      if (doorway?.place === place) {
        return cityStart + x + doorway.x + doorway.width / 2;
      }
    }
    cityStart += city.length + city.openLand.length;
  }
  throw new Error(`no doorway for ${place}`);
}

function noEnemiesConfig(overrides: Partial<Config> = {}): Config {
  const off = { dayChancePercent: 0, nightChancePercent: 0 };
  return {
    ...baseConfig,
    robber: { ...baseConfig.robber, ...off },
    police: { ...baseConfig.police, ...off },
    taxCollector: { ...baseConfig.taxCollector, ...off },
    ...overrides,
  };
}

function makeEnemy(
  kind: EnemyKind,
  x: number,
  facing: "left" | "right",
): Enemy {
  return { kind, x, facing, mode: "chasing", chasedMs: 0, hasChased: true };
}

function play(
  initial: GameState,
  config: Config,
  decide: (state: GameState, stepIndex: number) => Actions,
  done: (state: GameState, stepIndex: number) => boolean,
  maxSteps = 5_000,
) {
  const random = seededRandom();
  const singleCounts = new Map<SoundName, number>();
  const loopCounts = new Map<SoundName, number>();
  let state = initial;

  for (let i = 0; i < maxSteps; i++) {
    const next = step(state, decide(state, i), config, random);
    for (const name of soundsBetween(state, next, config)) {
      singleCounts.set(name, (singleCounts.get(name) ?? 0) + 1);
    }
    for (const name of loopsOf(next, config).keys()) {
      loopCounts.set(name, (loopCounts.get(name) ?? 0) + 1);
    }
    state = next;
    if (done(state, i)) {
      return { state, singleCounts, loopCounts };
    }
  }
  throw new Error("scenario did not finish in time");
}

function count(map: ReadonlyMap<SoundName, number>, name: SoundName): number {
  return map.get(name) ?? 0;
}

function stateAt(
  config: Config,
  x: number,
  options: {
    readonly hour?: number;
    readonly elapsedMs?: number;
    readonly player?: Partial<PlayerState>;
    readonly enemies?: readonly Enemy[];
  } = {},
): GameState {
  const base = startGame(config, seededRandom());
  return {
    ...base,
    time: {
      ...base.time,
      hour: options.hour ?? 12,
      elapsedMs: options.elapsedMs ?? 0,
    },
    character: { ...base.character, x },
    player: { ...base.player, ...options.player },
    enemies: options.enemies ?? [],
  };
}

describe("whole chases played with step()", () => {
  it("gives up after chaseSeconds with one runs sound", () => {
    const config = noEnemiesConfig({
      robber: {
        ...baseConfig.robber,
        chaseSeconds: 2,
        dayChancePercent: 0,
        nightChancePercent: 0,
      },
    });
    const x = 1000;
    const initial = stateAt(config, x, {
      player: { moneyCents: 500, haircutUntilDay: 5 },
      enemies: [makeEnemy("robber", x - EDGE + 10, "right")],
    });
    const { singleCounts, loopCounts } = play(
      initial,
      config,
      () => right,
      (state) => state.enemies.length === 0,
    );
    expect(count(loopCounts, "robber-chase")).toBeGreaterThan(0);
    expect(count(loopCounts, "robber-steps")).toBeGreaterThan(0);
    expect(count(singleCounts, "robber-runs")).toBe(1);
    expect(count(singleCounts, "robber-catches")).toBe(0);
  });

  it("plays no runs sound when an enemy is outrun", () => {
    const config = noEnemiesConfig({
      walking: { speedPixelsPerSecond: 120 },
    });
    const x = 1000;
    const initial = stateAt(config, x, {
      player: { moneyCents: 500, haircutUntilDay: 5 },
      enemies: [makeEnemy("robber", x - EDGE + 10, "right")],
    });
    const { singleCounts, loopCounts } = play(
      initial,
      config,
      () => right,
      (state) => state.enemies.length === 0,
    );
    expect(count(loopCounts, "robber-chase")).toBeGreaterThan(0);
    expect(count(loopCounts, "robber-steps")).toBeGreaterThan(0);
    expect(count(singleCounts, "robber-runs")).toBe(0);
    expect(count(singleCounts, "robber-catches")).toBe(0);
  });

  it("hides in a shop and comes out while the enemy is near and after it has gone, with one runs sound", () => {
    const config = noEnemiesConfig({
      doorway: { enterDurationSeconds: 0.1, insideDurationSeconds: 0.1 },
    });
    const x = doorwayOf("allNightStore");
    const initial = stateAt(config, x, {
      player: { moneyCents: 500, bottles: 0, haircutUntilDay: 5 },
      enemies: [makeEnemy("robber", x - 40, "right")],
    });

    let sawStepsAfterComingOut = false;
    const { singleCounts } = play(
      initial,
      config,
      (_, i) => (i === 0 ? enter : none),
      (state, i) => {
        if (
          i > 30 &&
          state.character.activity.kind === "standing" &&
          state.enemies.length > 0 &&
          loopsOf(state, config).has("robber-steps")
        ) {
          sawStepsAfterComingOut = true;
        }
        return (
          state.character.activity.kind === "standing" &&
          state.enemies.length === 0
        );
      },
    );
    expect(sawStepsAfterComingOut).toBe(true);
    expect(count(singleCounts, "go-in")).toBe(1);
    expect(count(singleCounts, "come-out")).toBe(1);
    expect(count(singleCounts, "robber-runs")).toBe(1);
    expect(count(singleCounts, "robber-catches")).toBe(0);
  });

  it("plays one runs sound when getting a haircut during a police chase", () => {
    const config = noEnemiesConfig({
      doorway: { enterDurationSeconds: 0.1, insideDurationSeconds: 0.1 },
    });
    const x = doorwayOf("barber");
    const initial = stateAt(config, x, {
      player: { moneyCents: config.barber.priceCents, haircutUntilDay: 0 },
      enemies: [makeEnemy("police", x - 60, "right")],
    });
    const { singleCounts, loopCounts } = play(
      initial,
      config,
      (_, i) => (i === 0 ? enter : none),
      (state) =>
        state.character.activity.kind === "standing" &&
        state.enemies.length === 0,
    );
    expect(count(loopCounts, "police-steps")).toBeGreaterThan(0);
    expect(count(singleCounts, "police-runs")).toBe(1);
    expect(count(singleCounts, "police-catches")).toBe(0);
  });

  it.each([
    {
      kind: "robber" as const,
      place: "allNightStore" as const,
      price: baseConfig.allNightStore.priceCents,
      runs: "robber-runs" as const,
    },
    {
      kind: "taxCollector" as const,
      place: "restaurant" as const,
      price: baseConfig.restaurant.priceCents,
      runs: "tax-collector-runs" as const,
    },
  ])(
    "plays one runs sound when cash is spent during a $kind chase",
    ({ kind, place, price, runs }) => {
      const config = noEnemiesConfig({
        doorway: { enterDurationSeconds: 0.1, insideDurationSeconds: 0.1 },
      });
      const x = doorwayOf(place);
      const initial = stateAt(config, x, {
        player: { moneyCents: price, bottles: 0, haircutUntilDay: 5 },
        enemies: [makeEnemy(kind, x - 60, "right")],
      });
      const { singleCounts } = play(
        initial,
        config,
        (_, i) => (i === 0 ? enter : none),
        (state) =>
          state.character.activity.kind === "standing" &&
          state.enemies.length === 0,
      );
      expect(count(singleCounts, runs)).toBe(1);
    },
  );

  it("plays robber-runs when police appear, and no sound for a harmless policeman", () => {
    const config = noEnemiesConfig({
      police: {
        ...baseConfig.police,
        dayChancePercent: 100,
        nightChancePercent: 100,
      },
    });
    const x = 1000;
    const initial = stateAt(config, x, {
      elapsedMs: config.time.daytimeHourSeconds * 1000 - STEP_MS,
      player: { moneyCents: 500, haircutUntilDay: 5 },
      enemies: [makeEnemy("robber", x - 80, "right")],
    });
    const { singleCounts, loopCounts } = play(
      initial,
      config,
      () => none,
      (state) => state.enemies.length === 0,
    );
    expect(count(singleCounts, "robber-runs")).toBe(1);
    expect(count(singleCounts, "robber-catches")).toBe(0);
    expect(count(loopCounts, "police-chase")).toBe(0);
    expect(count(loopCounts, "police-steps")).toBe(0);
    expect(count(singleCounts, "police-runs")).toBe(0);
    expect(count(singleCounts, "police-catches")).toBe(0);
  });

  it("plays catches and runs on a robbery", () => {
    const config = noEnemiesConfig();
    const x = 1000;
    const initial = stateAt(config, x, {
      player: { moneyCents: 500, haircutUntilDay: 5 },
      enemies: [makeEnemy("robber", x - 40, "right")],
    });
    const { singleCounts, loopCounts } = play(
      initial,
      config,
      () => none,
      (state) => state.enemies.length === 0,
    );
    expect(count(loopCounts, "robber-chase")).toBeGreaterThan(0);
    expect(count(loopCounts, "robber-steps")).toBeGreaterThan(0);
    expect(count(singleCounts, "robber-catches")).toBe(1);
    expect(count(singleCounts, "robber-runs")).toBe(1);
  });

  it("plays robber-runs a second time when caught by a passing robber", () => {
    const config = noEnemiesConfig({
      walking: { speedPixelsPerSecond: 140 },
      doorway: { enterDurationSeconds: 0.1, insideDurationSeconds: 0.1 },
    });
    const x = doorwayOf("allNightStore");
    // Robber approaches from the right (facing left); when player hides, robber turns right (passing).
    const initial = stateAt(config, x, {
      player: { moneyCents: 500, bottles: 1, haircutUntilDay: 5 },
      enemies: [makeEnemy("robber", x + 30, "left")],
    });
    const { singleCounts } = play(
      initial,
      config,
      (state, i) => {
        if (i === 0) {
          return enter;
        }
        // After coming out, walk right to catch up with the passing robber.
        return state.player.moneyCents > 0 ? right : none;
      },
      (state) => state.player.moneyCents === 0 && state.enemies.length === 0,
    );
    expect(count(singleCounts, "robber-catches")).toBe(1);
    expect(count(singleCounts, "robber-runs")).toBe(2);
  });

  it("plays police-catches and no police-runs or come-out for jail from start to end", () => {
    const config = noEnemiesConfig({
      jail: { ...baseConfig.jail, durationSeconds: 0.2 },
    });
    const x = 1000;
    const initial = stateAt(config, x, {
      player: { haircutUntilDay: 0 },
      enemies: [makeEnemy("police", x - 30, "right")],
    });
    let sawJailed = false;
    const { singleCounts, loopCounts } = play(
      initial,
      config,
      () => none,
      (state) => {
        if (state.character.activity.kind === "jailed") {
          sawJailed = true;
          expect(loopsOf(state, config).has("police-chase")).toBe(false);
          expect(loopsOf(state, config).has("police-steps")).toBe(false);
        }
        return sawJailed && state.character.activity.kind === "standing";
      },
    );
    expect(sawJailed).toBe(true);
    expect(count(loopCounts, "police-chase")).toBeGreaterThan(0);
    expect(count(singleCounts, "police-catches")).toBe(1);
    expect(count(singleCounts, "police-runs")).toBe(0);
    expect(count(singleCounts, "come-out")).toBe(0);
  });

  it("removes enemies at once on subway ride or sleep without a second runs sound", () => {
    const config = noEnemiesConfig({
      doorway: { enterDurationSeconds: 0.1, insideDurationSeconds: 0.1 },
      subway: { ...baseConfig.subway, rideDurationSeconds: 0.2 },
      sleep: { ...baseConfig.sleep, durationSeconds: 0.2 },
    });

    // Subway ride
    const south = cities[0];
    const door = south.station.doors.find(({ to }) => to === "West City")!;
    const stationDoorX = south.station.x + door.x + door.width / 2;
    const ride = play(
      stateAt(config, stationDoorX, {
        player: { moneyCents: 500, tickets: 1, haircutUntilDay: 5 },
        enemies: [makeEnemy("robber", stationDoorX - 40, "right")],
      }),
      config,
      (_, i) => (i === 0 ? enter : none),
      (state, i) => i > 10 && state.character.activity.kind === "standing",
    );
    expect(count(ride.singleCounts, "robber-runs")).toBe(1);
    expect(count(ride.singleCounts, "robber-catches")).toBe(0);
    expect(count(ride.loopCounts, "subway")).toBeGreaterThan(0);

    // Sleep at hostel
    const hostelX = doorwayOf("hostel");
    const sleep = play(
      stateAt(config, hostelX, {
        hour: 22,
        player: { moneyCents: config.hostel.priceCents, haircutUntilDay: 5 },
        enemies: [makeEnemy("robber", hostelX - 40, "right")],
      }),
      config,
      (_, i) => (i === 0 ? enter : none),
      (state, i) => i > 10 && state.character.activity.kind === "standing",
    );
    expect(count(sleep.singleCounts, "robber-runs")).toBe(1);
    expect(count(sleep.singleCounts, "come-out")).toBe(1);
    expect(count(sleep.singleCounts, "robber-catches")).toBe(0);
  });

  it("makes no sound for a policeman who never chases", () => {
    const config = noEnemiesConfig({
      police: {
        ...baseConfig.police,
        dayChancePercent: 100,
        nightChancePercent: 100,
      },
    });
    const x = 1000;
    const initial = stateAt(config, x, {
      elapsedMs: config.time.daytimeHourSeconds * 1000 - STEP_MS,
      player: { haircutUntilDay: 5 },
    });
    let sawPolice = false;
    const { singleCounts, loopCounts } = play(
      initial,
      config,
      () => none,
      (state) => {
        if (state.enemies.some((e) => e.kind === "police")) {
          sawPolice = true;
        }
        return sawPolice && state.enemies.length === 0;
      },
    );
    expect(sawPolice).toBe(true);
    expect(count(loopCounts, "police-chase")).toBe(0);
    expect(count(loopCounts, "police-steps")).toBe(0);
    expect(count(singleCounts, "police-runs")).toBe(0);
    expect(count(singleCounts, "police-catches")).toBe(0);
  });
});
