import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig as baseConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { cities, type DoorwayKind } from "./cities";
import { type EnemyKind, sendEnemies, stepEnemies } from "./enemies";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
  STEP_MS,
} from "./game";

const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };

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

function northCityX(): number {
  return (
    cities
      .slice(0, 3)
      .reduce(
        (sum, { length, openLand }) => sum + length + openLand.length,
        0,
      ) + 500
  );
}

function onlyEnemy(kind: EnemyKind): Config {
  const off = { dayChancePercent: 0, nightChancePercent: 0 };
  const on = { dayChancePercent: 100, nightChancePercent: 100 };
  return {
    ...baseConfig,
    robber: { ...baseConfig.robber, ...(kind === "robber" ? on : off) },
    police: { ...baseConfig.police, ...(kind === "police" ? on : off) },
    taxCollector: {
      ...baseConfig.taxCollector,
      ...(kind === "taxCollector" ? on : off),
    },
  };
}

function makeState(
  config: Config,
  x: number,
  player: Partial<PlayerState> = {},
): GameState {
  const base = startGame(config, seededRandom());
  return {
    ...base,
    time: { ...base.time, hour: 12 },
    character: { ...base.character, x },
    player: { ...base.player, ...player },
  };
}

describe("Enemy.hasChased", () => {
  it.each([
    {
      kind: "robber" as const,
      x: doorwayOf("allNightStore"),
      player: { moneyCents: 200, haircutUntilDay: 5 },
    },
    {
      kind: "police" as const,
      x: doorwayOf("allNightStore"),
      player: { moneyCents: 200, haircutUntilDay: 0 },
    },
    {
      kind: "taxCollector" as const,
      x: northCityX(),
      player: { moneyCents: 200, haircutUntilDay: 5 },
    },
  ])(
    "sets hasChased to true for a chasing $kind and keeps it through passing and leaving",
    ({ kind, x, player }) => {
      const config = onlyEnemy(kind);
      const random = seededRandom();
      const sent = sendEnemies(makeState(config, x, player), config, random);
      const enemy = sent.enemies.find((e) => e.kind === kind);
      expect(enemy).toBeDefined();
      expect(enemy!.mode).toBe("chasing");
      expect(enemy!.hasChased).toBe(true);

      // Comes into the picture; at its edge an enemy that turns around is gone at once.
      let near = sent;
      for (let i = 0; i < 20; i++) {
        near = stepEnemies(near, config, STEP_MS);
      }

      // Hide -> passing, hasChased stays true.
      const hiding: GameState = {
        ...near,
        character: {
          ...near.character,
          activity: {
            kind: "entering",
            elapsedMs: 0,
            durationMs: config.doorway.enterDurationSeconds * 1000,
            place: "allNightStore",
          },
        },
      };
      const passing = stepEnemies(hiding, config, STEP_MS);
      const afterHide = passing.enemies.find((e) => e.kind === kind)!;
      expect(afterHide.mode).toBe("passing");
      expect(afterHide.hasChased).toBe(true);

      // No longer wanted -> leaving, hasChased still true.
      const harmless: GameState = {
        ...passing,
        player: { ...passing.player, moneyCents: 0, haircutUntilDay: 10 },
      };
      const leaving = stepEnemies(harmless, config, STEP_MS);
      const afterLeave = leaving.enemies.find((e) => e.kind === kind)!;
      expect(afterLeave.mode).toBe("leaving");
      expect(afterLeave.hasChased).toBe(true);
    },
  );

  it("sets hasChased to false for a policeman met with a haircut and keeps it false when the haircut runs out", () => {
    const config = onlyEnemy("police");
    const random = seededRandom();
    const sent = sendEnemies(
      makeState(config, doorwayOf("allNightStore"), { haircutUntilDay: 2 }),
      config,
      random,
    );
    const policeman = sent.enemies.find((e) => e.kind === "police");
    expect(policeman).toBeDefined();
    expect(policeman!.mode).toBe("leaving");
    expect(policeman!.hasChased).toBe(false);

    // Haircut expires while the policeman is still on the street.
    const expired: GameState = {
      ...sent,
      time: { ...sent.time, day: 2 },
    };
    const next = step(expired, none, config, random);
    const stillThere = next.enemies.find((e) => e.kind === "police");
    expect(stillThere).toBeDefined();
    expect(stillThere!.mode).toBe("leaving");
    expect(stillThere!.hasChased).toBe(false);
  });

  it("sets hasChased via step() when an enemy spawns on an hour change and hides in a shop", () => {
    const config = onlyEnemy("robber");
    const random = seededRandom();
    const base = makeState(config, doorwayOf("allNightStore"), {
      moneyCents: 500,
      haircutUntilDay: 5,
    });
    const almostHour: GameState = {
      ...base,
      time: {
        ...base.time,
        hour: 12,
        elapsedMs: config.time.daytimeHourSeconds * 1000 - STEP_MS,
      },
    };
    const spawned = step(almostHour, none, config, random);
    expect(spawned.enemies).toHaveLength(1);
    expect(spawned.enemies[0].hasChased).toBe(true);

    const entered = step(spawned, enter, config, random);
    expect(entered.enemies[0].mode).toBe("passing");
    expect(entered.enemies[0].hasChased).toBe(true);
  });
});
