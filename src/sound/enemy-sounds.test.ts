import { describe, expect, it } from "vitest";
import type { SoundName } from "../assets/sounds";
import type { Enemy, EnemyKind } from "../rules/enemies";
import { type GameState, startGame } from "../rules/game";
import type { NewsItem } from "../rules/news";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { loopsOf, soundsBetween } from "./heard";

const ENEMY_PREFIX: Readonly<Record<EnemyKind, string>> = {
  robber: "robber",
  police: "police",
  taxCollector: "tax-collector",
};

const KINDS: readonly EnemyKind[] = ["robber", "police", "taxCollector"];

function sound(
  kind: EnemyKind,
  suffix: "chase" | "steps" | "runs" | "catches",
): SoundName {
  return `${ENEMY_PREFIX[kind]}-${suffix}` as SoundName;
}

function baseState(): GameState {
  return startGame(config, seededRandom());
}

function makeEnemy(
  kind: EnemyKind,
  overrides: Partial<Omit<Enemy, "kind">> = {},
): Enemy {
  return {
    kind,
    x: baseState().character.x + 60,
    facing: "left",
    mode: "chasing",
    chasedMs: 0,
    hasChased: true,
    ...overrides,
  };
}

function sorted(sounds: readonly SoundName[]): SoundName[] {
  return [...sounds].sort();
}

describe("loopsOf for enemies", () => {
  it.each(KINDS)(
    "plays chase and steps while %s is chasing, and steps only while passing or leaving",
    (kind) => {
      const base = baseState();

      const chasing = loopsOf(
        {
          ...base,
          enemies: [makeEnemy(kind, { mode: "chasing", hasChased: true })],
        },
        config,
      );
      expect(chasing.get(sound(kind, "chase"))).toBe(1);
      expect(chasing.get(sound(kind, "steps"))).toBe(1);

      for (const mode of ["passing", "leaving"] as const) {
        const after = loopsOf(
          { ...base, enemies: [makeEnemy(kind, { mode, hasChased: true })] },
          config,
        );
        expect(after.has(sound(kind, "chase")), mode).toBe(false);
        expect(after.get(sound(kind, "steps")), mode).toBe(1);
      }
    },
  );

  it("plays nothing for a policeman who never chased", () => {
    const base = baseState();
    const loops = loopsOf(
      {
        ...base,
        enemies: [makeEnemy("police", { mode: "leaving", hasChased: false })],
      },
      config,
    );
    expect(loops.has("police-chase")).toBe(false);
    expect(loops.has("police-steps")).toBe(false);
  });

  it("plays sounds of several enemies at the same time", () => {
    const base = baseState();
    const loops = loopsOf(
      {
        ...base,
        enemies: [
          makeEnemy("police", { mode: "chasing", hasChased: true }),
          makeEnemy("taxCollector", { mode: "chasing", hasChased: true }),
          makeEnemy("robber", { mode: "leaving", hasChased: true }),
        ],
      },
      config,
    );
    expect(loops.get("police-chase")).toBe(1);
    expect(loops.get("police-steps")).toBe(1);
    expect(loops.get("tax-collector-chase")).toBe(1);
    expect(loops.get("tax-collector-steps")).toBe(1);
    expect(loops.has("robber-chase")).toBe(false);
    expect(loops.get("robber-steps")).toBe(1);
  });

  it("treats an enemy without hasChased (older saved game) as hasChased: false", () => {
    const base = baseState();
    const oldChasing = {
      kind: "robber",
      x: base.character.x + 50,
      facing: "left",
      mode: "chasing",
      chasedMs: 100,
    } as unknown as Enemy;
    const loops = loopsOf({ ...base, enemies: [oldChasing] }, config);
    expect(loops.get("robber-chase")).toBe(1);
    expect(loops.has("robber-steps")).toBe(false);

    const oldLeaving = { ...oldChasing, mode: "leaving" } as unknown as Enemy;
    const leavingLoops = loopsOf({ ...base, enemies: [oldLeaving] }, config);
    expect(leavingLoops.has("robber-chase")).toBe(false);
    expect(leavingLoops.has("robber-steps")).toBe(false);
  });
});

describe("soundsBetween for enemies", () => {
  it.each(KINDS)(
    "plays runs for %s when chasing becomes passing or leaving, and not otherwise",
    (kind) => {
      const base = baseState();
      const chasing = {
        ...base,
        enemies: [makeEnemy(kind, { mode: "chasing" })],
      };
      const passing = {
        ...base,
        enemies: [makeEnemy(kind, { mode: "passing" })],
      };
      const leaving = {
        ...base,
        enemies: [makeEnemy(kind, { mode: "leaving" })],
      };
      const gone = { ...base, enemies: [] };

      expect(soundsBetween(chasing, passing, config)).toEqual([
        sound(kind, "runs"),
      ]);
      expect(soundsBetween(chasing, leaving, config)).toEqual([
        sound(kind, "runs"),
      ]);
      expect(soundsBetween(passing, leaving, config)).toEqual([]);
      expect(soundsBetween(chasing, gone, config)).toEqual([]);
    },
  );

  it.each(["robber", "taxCollector"] as const)(
    "plays catches and runs for a robbery by a chasing or passing %s, and handles equal news objects",
    (kind) => {
      const base = baseState();
      const robbed1: NewsItem = { kind: "robbed", by: kind, cents: 200 };
      const robbed2: NewsItem = { kind: "robbed", by: kind, cents: 200 };

      // Chasing -> leaving with new robbed news: both catches and runs once.
      const chasing = {
        ...base,
        enemies: [makeEnemy(kind, { mode: "chasing" })],
      };
      const afterRob1: GameState = {
        ...base,
        enemies: [makeEnemy(kind, { mode: "leaving" })],
        news: { items: [robbed1], shownMs: 0 },
      };
      expect(sorted(soundsBetween(chasing, afterRob1, config))).toEqual(
        sorted([sound(kind, "catches"), sound(kind, "runs")]),
      );

      // Same news object again -> no sound.
      const nextStep: GameState = {
        ...afterRob1,
        news: { items: [robbed1], shownMs: 10 },
      };
      expect(soundsBetween(afterRob1, nextStep, config)).toEqual([]);

      // Passing -> leaving with a second, equal-valued but distinct news object: both catches and runs.
      const passing: GameState = {
        ...base,
        enemies: [makeEnemy(kind, { mode: "passing" })],
        news: { items: [robbed1], shownMs: 10 },
      };
      const afterRob2: GameState = {
        ...base,
        enemies: [makeEnemy(kind, { mode: "leaving" })],
        news: { items: [robbed1, robbed2], shownMs: 0 },
      };
      expect(sorted(soundsBetween(passing, afterRob2, config))).toEqual(
        sorted([sound(kind, "catches"), sound(kind, "runs")]),
      );
    },
  );

  it("plays only police-catches on jail even while robber and taxCollector were chasing", () => {
    const base = baseState();
    const before: GameState = {
      ...base,
      enemies: [
        makeEnemy("police", { mode: "chasing" }),
        makeEnemy("robber", { mode: "chasing" }),
        makeEnemy("taxCollector", { mode: "chasing" }),
      ],
    };
    const jailed: GameState = {
      ...base,
      character: {
        ...base.character,
        activity: { kind: "jailed", elapsedMs: 0, durationMs: 5000 },
      },
      enemies: [],
      news: { items: [{ kind: "jailed" }], shownMs: 0 },
    };
    expect(soundsBetween(before, jailed, config)).toEqual(["police-catches"]);

    // Staying jailed with the same news object -> no sound.
    const stillJailed: GameState = {
      ...jailed,
      character: {
        ...jailed.character,
        activity: { kind: "jailed", elapsedMs: 10, durationMs: 5000 },
      },
    };
    expect(soundsBetween(jailed, stillJailed, config)).toEqual([]);
  });

  it("plays sounds for several enemies and for a door and an enemy in one step", () => {
    const base = baseState();
    const before: GameState = {
      ...base,
      enemies: [
        makeEnemy("robber", { mode: "chasing" }),
        makeEnemy("taxCollector", { mode: "chasing" }),
      ],
    };
    const after: GameState = {
      ...base,
      character: {
        ...base.character,
        activity: {
          kind: "entering",
          elapsedMs: 0,
          durationMs: 1000,
          place: "foodShop",
        },
      },
      enemies: [
        makeEnemy("robber", { mode: "passing" }),
        makeEnemy("taxCollector", { mode: "passing" }),
      ],
    };
    expect(sorted(soundsBetween(before, after, config))).toEqual(
      sorted(["go-in", "robber-runs", "tax-collector-runs"]),
    );
  });

  it("plays nothing if before had ended, and only game-over or fanfare when the game ends", () => {
    const base = baseState();
    const lost: GameState = {
      ...base,
      player: { ...base.player, food: 0, alcohol: 0 },
    };
    const won: GameState = {
      ...base,
      player: { ...base.player, moneyCents: config.goal.moneyCents },
    };
    const chasing: GameState = {
      ...base,
      enemies: [makeEnemy("robber", { mode: "chasing" })],
    };
    const robbedAndLost: GameState = {
      ...lost,
      enemies: [makeEnemy("robber", { mode: "leaving" })],
      news: {
        items: [{ kind: "robbed", by: "robber", cents: 100 }],
        shownMs: 0,
      },
    };

    expect(soundsBetween(chasing, robbedAndLost, config)).toEqual([
      "game-over",
    ]);
    expect(
      soundsBetween(
        chasing,
        { ...won, enemies: [makeEnemy("robber", { mode: "leaving" })] },
        config,
      ),
    ).toEqual(["fanfare"]);
    expect(soundsBetween(lost, robbedAndLost, config)).toEqual([]);
  });
});
