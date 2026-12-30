import type { Config } from "../config/config";
import type { CharacterState, Direction } from "./character";
import type { GameState, Random } from "./game";
import { cityAt, distance, EDGE, JAIL_X, wrap } from "./map";
import { isStreetVisible, tell } from "./news";
import { isDaytime } from "./time";
import { hasHaircut } from "./trades";

export type Thief = "robber" | "taxCollector";
export type EnemyKind = Thief | "police";

export interface Enemy {
  readonly kind: EnemyKind;
  /** Middle of the enemy on the line, with fractions. */
  readonly x: number;
  readonly facing: Direction;
  /** A passing one has lost the character but can still meet it, a leaving one is harmless. */
  readonly mode: "chasing" | "passing" | "leaving";
  /** Real time since it has appeared. */
  readonly chasedMs: number;
}

/** Being behind the bars. */
export interface Jailed {
  readonly kind: "jailed";
  readonly elapsedMs: number;
  readonly durationMs: number;
}

/** How near an enemy has to come to catch the character. */
export const CATCH_PIXELS = 8;

const KINDS: readonly EnemyKind[] = ["robber", "police", "taxCollector"];

/** Whether the character is on the street, where enemies can catch it. */
export function isExposed({ kind }: CharacterState["activity"]): boolean {
  return (
    kind === "standing" ||
    kind === "walking" ||
    kind === "pickingUp" ||
    kind === "buying"
  );
}

/** Whether the player has something to fear from an enemy of this kind. */
export function isWanted(kind: EnemyKind, state: GameState): boolean {
  const city = cityAt(state.character.x);
  if (!city) {
    return false;
  }
  if (kind === "police") {
    return !hasHaircut(state);
  }
  return (
    state.player.moneyCents > 0 &&
    (kind === "robber" || city.name === "North City")
  );
}

/** Lets enemies appear by chance at the beginning of an hour. */
export function sendEnemies(
  state: GameState,
  config: Config,
  random: Random,
): GameState {
  const { character, time } = state;
  if (!isExposed(character.activity)) {
    return state;
  }
  const enemies = [...state.enemies];
  for (const kind of KINDS) {
    const { dayChancePercent, nightChancePercent } = config[kind];
    const chance = isDaytime(time.hour) ? dayChancePercent : nightChancePercent;
    if (
      chance === 0 ||
      enemies.some((enemy) => enemy.kind === kind) ||
      !isWanted(kind, state) ||
      random() * 100 >= chance
    ) {
      continue;
    }
    const left = wrap(character.x - EDGE);
    const right = wrap(character.x + EDGE);
    const [first, second] = random() < 0.5 ? [left, right] : [right, left];
    const x = cityAt(first) === cityAt(character.x) ? first : second;
    const facing = x === left ? "right" : "left";
    enemies.push({ kind, x, facing, mode: "chasing", chasedMs: 0 });
  }
  return { ...state, enemies };
}

function opposite(direction: Direction): Direction {
  return direction === "left" ? "right" : "left";
}

function moveEnemy(
  enemy: Enemy,
  state: GameState,
  config: Config,
  stepMs: number,
): Enemy {
  const { kind } = enemy;
  let { facing, mode, chasedMs } = enemy;
  if (mode === "chasing") {
    chasedMs += stepMs;
    const way = distance(enemy.x, state.character.x);
    if (way !== 0) {
      facing = way > 0 ? "right" : "left";
    }
    if (!isExposed(state.character.activity)) {
      mode = "passing";
    } else if (
      !isWanted(kind, state) ||
      chasedMs >= config.enemies.chaseSeconds * 1000
    ) {
      mode = "leaving";
      facing = way === 0 ? facing : opposite(facing);
    }
  } else if (mode === "passing" && !isWanted(kind, state)) {
    mode = "leaving";
  }
  const way = (config[kind].speedPixelsPerSecond * stepMs) / 1000;
  const x = wrap(enemy.x + (facing === "right" ? way : -way));
  return { kind, x, facing, mode, chasedMs };
}

/** What the character was doing stops. */
function rob(state: GameState, thief: Enemy, by: Thief): GameState {
  const { character, player } = state;
  const robbed: GameState = {
    ...state,
    character: { ...character, activity: { kind: "standing" } },
    player: { ...player, moneyCents: 0 },
    enemies: state.enemies.map((enemy) =>
      enemy === thief ? { ...enemy, mode: "leaving" } : enemy,
    ),
  };
  return tell(robbed, { kind: "robbed", by, cents: player.moneyCents });
}

/** What the character was doing stops here as well. */
function jail(state: GameState, config: Config): GameState {
  const activity: Jailed = {
    kind: "jailed",
    elapsedMs: 0,
    durationMs: config.jail.durationSeconds * 1000,
  };
  const jailed: GameState = {
    ...state,
    character: { x: JAIL_X, facing: "right", activity },
    enemies: [],
  };
  return tell(jailed, { kind: "jailed" });
}

/** Moves the enemies after the character and lets them catch it. */
export function stepEnemies(
  state: GameState,
  config: Config,
  stepMs: number,
): GameState {
  if (state.enemies.length === 0) {
    return state;
  }
  if (!isStreetVisible(state)) {
    return { ...state, enemies: [] };
  }
  const moved = state.enemies.map((enemy) =>
    moveEnemy(enemy, state, config, stepMs),
  );
  const { x, activity } = state.character;
  const farFrom = (enemy: Enemy) => Math.abs(distance(x, enemy.x));
  let now: GameState = { ...state, enemies: moved };
  for (const enemy of isExposed(activity) ? moved : []) {
    if (
      enemy.mode === "leaving" ||
      farFrom(enemy) > CATCH_PIXELS ||
      !isWanted(enemy.kind, now)
    ) {
      continue;
    }
    if (enemy.kind === "police") {
      return jail(now, config);
    }
    now = rob(now, enemy, enemy.kind);
  }
  return {
    ...now,
    enemies: now.enemies.filter(
      (enemy) => enemy.mode === "chasing" || farFrom(enemy) <= EDGE,
    ),
  };
}
