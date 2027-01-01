import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkConfig, type Config } from "../config/config";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import type { CharacterState, Direction } from "./character";
import { cities, type CityName, type DoorwayKind } from "./cities";
import {
  CATCH_PIXELS,
  type Enemy,
  type EnemyKind,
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
import { distance, doorwayAt, EDGE, LINE_LENGTH, wrap } from "./map";
import type { TimeState } from "./time";

const none: Actions = { walk: null, presses: new Set() };
const enter: Actions = { walk: null, presses: new Set(["enter"]) };
const left: Actions = { walk: "left", presses: new Set() };
const right: Actions = { walk: "right", presses: new Set() };

const MONDAY = 1;
const timed = { elapsedMs: 0, durationMs: 1000 };

const at = (day: number, hour: number, elapsedMs = 0): TimeState => ({
  day,
  hour,
  elapsedMs,
  playedMs: 0,
});

function cityStart(name: CityName): number {
  let start = 0;
  for (const city of cities) {
    if (city.name === name) {
      return start;
    }
    start += city.length + city.openLand.length;
  }
  throw new Error(`there is no ${name}`);
}

function doorOf(place: DoorwayKind): number {
  let start = 0;
  for (const { buildings, length, openLand } of cities) {
    for (const { x, doorway } of buildings) {
      if (doorway?.place === place) {
        const position = start + x + doorway.x + doorway.width / 2;
        expect(doorwayAt(position)?.place).toBe(place);
        return position;
      }
    }
    start += length + openLand.length;
  }
  throw new Error(`there is no ${place}`);
}

function enemy(
  kind: EnemyKind,
  x: number,
  facing: Direction = "right",
  mode: Enemy["mode"] = "chasing",
  chasedMs = 0,
): Enemy {
  return {
    kind,
    x: wrap(x),
    facing,
    mode,
    chasedMs,
    hasChased: mode !== "leaving",
  };
}

function game({
  x = 2000,
  facing = "right" as Direction,
  activity = { kind: "standing" } as CharacterState["activity"],
  time = at(MONDAY, 12),
  player = {} as Partial<PlayerState>,
  enemies = [] as readonly Enemy[],
  using = config,
} = {}): GameState {
  const start = startGame(using, seededRandom());
  return {
    ...start,
    time,
    character: { x: wrap(x), facing, activity },
    items: [],
    player: {
      ...start.player,
      moneyCents: 1200,
      food: 100,
      rest: 100,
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

describe("enemies turning around", () => {
  it.each<readonly ["robber" | "taxCollector", number]>([
    ["robber", 2000],
    ["taxCollector", cityStart("North City") + 1000],
  ])(
    "%s faces away after a catch from both sides, turns when landing at the same place, and cannot be caught up with",
    (kind, startX) => {
      // Catching from the left turns the thief left, and the player cannot catch up.
      const fromLeft = game({
        x: startX,
        enemies: [enemy(kind, startX - 5, "right", "chasing")],
      });
      const robbedLeft = play(fromLeft, none, 1);
      expect(robbedLeft.player.moneyCents).toBe(0);
      expect(robbedLeft.enemies[0].mode).toBe("leaving");
      expect(robbedLeft.enemies[0].facing).toBe("left");

      const chasedLeft = play(robbedLeft, left, 200);
      expect(chasedLeft.enemies).toHaveLength(1);
      expect(
        Math.abs(distance(chasedLeft.character.x, chasedLeft.enemies[0].x)),
      ).toBeGreaterThan(
        Math.abs(distance(robbedLeft.character.x, robbedLeft.enemies[0].x)),
      );
      expect(play(chasedLeft, left, 4000).enemies).toEqual([]);

      // Catching from the right turns the thief right.
      const fromRight = game({
        x: startX,
        enemies: [enemy(kind, startX + 5, "left", "chasing")],
      });
      const robbedRight = play(fromRight, none, 1);
      expect(robbedRight.player.moneyCents).toBe(0);
      expect(robbedRight.enemies[0].mode).toBe("leaving");
      expect(robbedRight.enemies[0].facing).toBe("right");

      // Landing at the exact same place after moving turns against the former direction.
      const exactStep: Config = {
        ...config,
        [kind]: { ...config[kind], speedPixelsPerSecond: 50 },
      };
      const landFromLeft = game({
        x: startX,
        enemies: [enemy(kind, startX - 0.5, "right", "chasing")],
        using: exactStep,
      });
      const turnedLeft = stepEnemies(landFromLeft, exactStep, STEP_MS);
      expect(turnedLeft.player.moneyCents).toBe(0);
      expect(turnedLeft.enemies[0].x).toBe(startX);
      expect(turnedLeft.enemies[0].mode).toBe("leaving");
      expect(turnedLeft.enemies[0].facing).toBe("left");

      const landFromRight = game({
        x: startX,
        enemies: [enemy(kind, startX + 0.5, "left", "chasing")],
        using: exactStep,
      });
      const turnedRight = stepEnemies(landFromRight, exactStep, STEP_MS);
      expect(turnedRight.player.moneyCents).toBe(0);
      expect(turnedRight.enemies[0].x).toBe(startX);
      expect(turnedRight.enemies[0].mode).toBe("leaving");
      expect(turnedRight.enemies[0].facing).toBe("right");

      // A passing thief that catches also faces away from the character.
      const passingCatch = game({
        x: startX,
        enemies: [enemy(kind, startX + 4, "left", "passing")],
      });
      const robbedPassing = stepEnemies(passingCatch, config, STEP_MS);
      expect(robbedPassing.player.moneyCents).toBe(0);
      expect(robbedPassing.enemies[0].mode).toBe("leaving");
      expect(robbedPassing.enemies[0].facing).toBe("right");
    },
  );

  it("keeps its direction when chasing at the same place", () => {
    // High speed moves past CATCH_PIXELS in one step so no catch occurs.
    const fast: Config = {
      ...config,
      robber: { ...config.robber, speedPixelsPerSecond: 1000 },
    };
    for (const facing of ["left", "right"] as const) {
      const start = game({
        x: 2000,
        enemies: [enemy("robber", 2000, facing, "chasing")],
        using: fast,
      });
      const next = stepEnemies(start, fast, STEP_MS);
      expect(next.enemies[0].mode).toBe("chasing");
      expect(next.enemies[0].facing).toBe(facing);
      expect(next.enemies[0].x).toBe(facing === "right" ? 2010 : 1990);
    }
  });

  it("turns a chasing robber away from an exposed character when police appear, even past the policeman", () => {
    for (const [policeMode, haircutUntilDay] of [
      ["leaving", 10],
      ["chasing", 1],
      ["passing", 1],
    ] as const) {
      // Character left of robber -> robber flees right, also when police are to the right.
      for (const policeX of [1900, 2100]) {
        const state = game({
          x: 2000,
          player: { moneyCents: 1000, haircutUntilDay },
          enemies: [
            enemy("police", policeX, "left", policeMode),
            enemy("robber", 2040, "left", "chasing"),
          ],
        });
        const next = stepEnemies(state, config, STEP_MS);
        const robber = next.enemies.find(({ kind }) => kind === "robber");
        expect(robber?.mode, `${policeMode}/${policeX}`).toBe("leaving");
        expect(robber?.facing, `${policeMode}/${policeX}`).toBe("right");
      }

      // Character right of robber -> robber flees left, also when police are to the left.
      for (const policeX of [1900, 2100]) {
        const state = game({
          x: 2000,
          player: { moneyCents: 1000, haircutUntilDay },
          enemies: [
            enemy("police", policeX, "right", policeMode),
            enemy("robber", 1960, "right", "chasing"),
          ],
        });
        const next = stepEnemies(state, config, STEP_MS);
        const robber = next.enemies.find(({ kind }) => kind === "robber");
        expect(robber?.mode, `${policeMode}/${policeX}`).toBe("leaving");
        expect(robber?.facing, `${policeMode}/${policeX}`).toBe("left");
      }
    }

    // Across the end of the line: character at LINE_LENGTH - 10 is left of robber at 10 -> flees right.
    const acrossEnd = game({
      x: LINE_LENGTH - 10,
      player: { moneyCents: 1000, haircutUntilDay: 10 },
      enemies: [
        enemy("police", 50, "left", "leaving"),
        enemy("robber", 10, "left", "chasing"),
      ],
    });
    const wrapped = stepEnemies(acrossEnd, config, STEP_MS);
    const wrappedRobber = wrapped.enemies.find(({ kind }) => kind === "robber");
    expect(wrappedRobber?.mode).toBe("leaving");
    expect(wrappedRobber?.facing).toBe("right");
  });

  it("turns a chasing robber against its direction when police appear at the same place or while hidden", () => {
    for (const facing of ["left", "right"] as const) {
      const opposite = facing === "left" ? "right" : "left";

      // At the same place as an exposed character.
      const samePlace = game({
        x: 2000,
        player: { moneyCents: 1000, haircutUntilDay: 10 },
        enemies: [
          enemy("police", 1900, "right", "leaving"),
          enemy("robber", 2000, facing, "chasing"),
        ],
      });
      const atSame = stepEnemies(samePlace, config, STEP_MS);
      const robberSame = atSame.enemies.find(({ kind }) => kind === "robber");
      expect(robberSame?.mode).toBe("leaving");
      expect(robberSame?.facing).toBe(opposite);
      expect(atSame.player.moneyCents).toBe(1000);

      // While the character is hidden: becomes leaving (not passing) and turns against its direction.
      const hidden = game({
        x: 2000,
        activity: { kind: "entering", ...timed, place: "allNightStore" },
        player: { moneyCents: 1000, haircutUntilDay: 10 },
        enemies: [
          enemy("police", 1900, "right", "leaving"),
          enemy("robber", 2040, facing, "chasing", 500),
        ],
      });
      const whileHidden = stepEnemies(hidden, config, STEP_MS);
      const robberHidden = whileHidden.enemies.find(
        ({ kind }) => kind === "robber",
      );
      expect(robberHidden?.mode).toBe("leaving");
      expect(robberHidden?.facing).toBe(opposite);
      expect(robberHidden?.chasedMs).toBe(500);
    }
  });

  it("keeps the direction of a passing or leaving robber when police appear", () => {
    for (const robberMode of ["passing", "leaving"] as const) {
      for (const facing of ["left", "right"] as const) {
        const state = game({
          x: 2000,
          player: { moneyCents: 1000, haircutUntilDay: 10 },
          enemies: [
            enemy("police", 1900, "right", "leaving"),
            enemy("robber", 1960, facing, robberMode),
          ],
        });
        const next = stepEnemies(state, config, STEP_MS);
        const robber = next.enemies.find(({ kind }) => kind === "robber");
        expect(robber?.mode, `${robberMode}/${facing}`).toBe("leaving");
        expect(robber?.facing, `${robberMode}/${facing}`).toBe(facing);
      }
    }
  });

  it("turns around without growing chasedMs when the character hides, also past the enemy", () => {
    const visibleHidden: readonly CharacterState["activity"][] = [
      { kind: "entering", ...timed, place: "allNightStore" },
      {
        kind: "inside",
        ...timed,
        place: "allNightStore",
        traded: false,
        refusal: null,
      },
      { kind: "boarding", ...timed, to: "West City" },
    ];
    for (const activity of visibleHidden) {
      for (const facing of ["left", "right"] as const) {
        const opposite = facing === "left" ? "right" : "left";
        const state = game({
          x: 2000,
          activity,
          enemies: [enemy("robber", 1950, facing, "chasing", 500)],
        });
        const next = stepEnemies(state, config, STEP_MS);
        expect(next.enemies[0].mode, `${activity.kind}/${facing}`).toBe(
          "passing",
        );
        expect(next.enemies[0].facing, `${activity.kind}/${facing}`).toBe(
          opposite,
        );
        expect(next.enemies[0].chasedMs, `${activity.kind}/${facing}`).toBe(
          500,
        );
      }
    }

    // Character moves to the middle of the doorway beyond the enemy: still turns against former direction.
    const middle = doorOf("allNightStore");
    const beyondLeft = game({
      x: middle - 11,
      enemies: [enemy("robber", middle - 1, "left", "chasing")],
    });
    const turnedRight = play(beyondLeft, enter, 1);
    expect(turnedRight.character.x).toBe(middle);
    expect(turnedRight.enemies[0].mode).toBe("passing");
    expect(turnedRight.enemies[0].facing).toBe("right");
    expect(turnedRight.enemies[0].x).toBeGreaterThan(middle - 1);

    const beyondRight = game({
      x: middle + 11,
      enemies: [enemy("robber", middle + 1, "right", "chasing")],
    });
    const turnedLeft = play(beyondRight, enter, 1);
    expect(turnedLeft.character.x).toBe(middle);
    expect(turnedLeft.enemies[0].mode).toBe("passing");
    expect(turnedLeft.enemies[0].facing).toBe("left");
    expect(turnedLeft.enemies[0].x).toBeLessThan(middle + 1);
  });

  it("lets a runner escape every kind with the delivered configuration, and catches one who stops for a second", () => {
    const json: unknown = JSON.parse(
      readFileSync("public/config.json", "utf8"),
    );
    const delivered = checkConfig(json);
    const noSpawn: Random = () => 0.99;
    const startX = cityStart("North City") + 500;

    for (const kind of ["robber", "taxCollector", "police"] as const) {
      const chaseSteps = Math.round(
        (delivered[kind].chaseSeconds * 1000) / STEP_MS,
      );
      const start = game({
        x: startX,
        player: {
          moneyCents: 1200,
          food: 100,
          rest: 100,
          alcohol: 0,
          haircutUntilDay: 1,
        },
        enemies: [enemy(kind, startX - EDGE, "right", "chasing")],
        using: delivered,
      });

      // Running from EDGE without a stop escapes.
      const escaped = play(start, right, chaseSteps, delivered, noSpawn);
      expect(escaped.player.moneyCents, `${kind} escape cash`).toBe(1200);
      expect(escaped.character.activity.kind, `${kind} escape activity`).toBe(
        "walking",
      );
      expect(escaped.enemies[0]?.mode, `${kind} escape mode`).toBe("leaving");
      expect(escaped.enemies[0]?.facing, `${kind} escape facing`).toBe("left");

      // Standing for one second first gets caught before the enemy gives up.
      let state = play(start, none, 1000 / STEP_MS, delivered, noSpawn);
      let caught = false;
      for (let i = 0; i < chaseSteps && !caught; i++) {
        state = step(state, right, delivered, noSpawn);
        caught =
          kind === "police"
            ? state.character.activity.kind === "jailed"
            : state.player.moneyCents === 0;
      }
      expect(caught, `${kind} caught after 1 s stop`).toBe(true);
      expect(
        Math.abs(distance(state.character.x, startX)),
        `${kind} moved`,
      ).toBeGreaterThan(CATCH_PIXELS);
    }
  });
});
