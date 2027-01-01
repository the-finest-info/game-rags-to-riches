import type { Config } from "../config/config";
import type { CharacterState, Direction } from "./character";
import type { City } from "./cities";
import type { GameState, PlayerState, Random } from "./game";
import { cityAt, distance, EDGE, JAIL_X, wrap } from "./map";
import { isStreetVisible, tell } from "./news";
import { runDown } from "./survival";
import { isDaytime, skipHours } from "./time";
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
  /** False: a policeman who never was after the character; he makes no sound (TS-13.2). */
  readonly hasChased: boolean;
}

/** Being behind the bars; the time of the game stands still until the character is out. */
export interface Jailed {
  readonly kind: "jailed";
  readonly elapsedMs: number;
  readonly durationMs: number;
}

/** How near an enemy has to come to catch the character. */
export const CATCH_PIXELS = 8;

/** The police come first, because they keep robbers away. */
const KINDS: readonly EnemyKind[] = ["police", "robber", "taxCollector"];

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
  return kind === "police" ? !hasHaircut(state) : state.player.moneyCents > 0;
}

/** Whether an enemy of this kind can appear among those who are on the street already. */
function canAppear(
  kind: EnemyKind,
  city: City,
  enemies: readonly Enemy[],
  state: GameState,
): boolean {
  const isThere = (other: EnemyKind) =>
    enemies.some((enemy) => enemy.kind === other);
  if (isThere(kind)) {
    return false;
  }
  switch (kind) {
    case "police":
      return true;
    case "robber":
      return !isThere("police") && isWanted(kind, state);
    case "taxCollector":
      return city.name === "North City" && isWanted(kind, state);
  }
}

/** Lets enemies appear by chance at the beginning of an hour. */
export function sendEnemies(
  state: GameState,
  config: Config,
  random: Random,
): GameState {
  const { character, time } = state;
  const city = cityAt(character.x);
  if (!city || !isExposed(character.activity)) {
    return state;
  }
  const enemies = [...state.enemies];
  for (const kind of KINDS) {
    const { dayChancePercent, nightChancePercent } = config[kind];
    const chance = isDaytime(time.hour) ? dayChancePercent : nightChancePercent;
    if (
      chance === 0 ||
      !canAppear(kind, city, enemies, state) ||
      random() * 100 >= chance
    ) {
      continue;
    }
    const left = wrap(character.x - EDGE);
    const right = wrap(character.x + EDGE);
    const [first, second] = random() < 0.5 ? [left, right] : [right, left];
    const x = cityAt(first) === city ? first : second;
    const facing = x === left ? "right" : "left";
    const hasChased = isWanted(kind, state);
    const mode = hasChased ? "chasing" : "leaving";
    enemies.push({ kind, x, facing, mode, chasedMs: 0, hasChased });
  }
  return { ...state, enemies };
}

/** The direction away from a position; at the same place the enemy turns around. */
function awayFrom(x: number, enemy: Enemy): Direction {
  const way = distance(enemy.x, x);
  return way === 0 ? turnedAround(enemy) : way > 0 ? "left" : "right";
}

function turnedAround({ facing }: Enemy): Direction {
  return facing === "right" ? "left" : "right";
}

function moveEnemy(
  enemy: Enemy,
  state: GameState,
  config: Config,
  stepMs: number,
): Enemy {
  const { kind } = enemy;
  let { facing, mode, chasedMs } = enemy;
  const { character, enemies } = state;
  const isAfraid =
    kind === "robber" && enemies.some((other) => other.kind === "police");
  if (mode === "chasing") {
    const isHidden = !isExposed(character.activity);
    if (isAfraid) {
      mode = "leaving";
    } else if (isHidden) {
      mode = "passing";
    } else {
      chasedMs += stepMs;
      if (
        !isWanted(kind, state) ||
        chasedMs >= config[kind].chaseSeconds * 1000
      ) {
        mode = "leaving";
      }
    }
    if (mode === "chasing") {
      const way = distance(enemy.x, character.x);
      if (way !== 0) {
        facing = way > 0 ? "right" : "left";
      }
    } else {
      // Whoever hides may have moved to the middle of the doorway, beyond the enemy.
      facing = isHidden ? turnedAround(enemy) : awayFrom(character.x, enemy);
    }
  } else if (mode === "passing" && (isAfraid || !isWanted(kind, state))) {
    mode = "leaving";
  }
  const way = (config[kind].speedPixelsPerSecond * stepMs) / 1000;
  const x = wrap(enemy.x + (facing === "right" ? way : -way));
  return { ...enemy, x, facing, mode, chasedMs };
}

/** What the character was doing stops, and the thief turns away. */
function rob(state: GameState, thief: Enemy, by: Thief): GameState {
  const { character, player } = state;
  const robbed: GameState = {
    ...state,
    character: { ...character, activity: { kind: "standing" } },
    player: { ...player, moneyCents: 0 },
    enemies: state.enemies.map((enemy) =>
      enemy === thief
        ? { ...enemy, mode: "leaving", facing: awayFrom(character.x, enemy) }
        : enemy,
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

/** The end of the stay, with what its hours bring and take. */
export function leaveJail(
  state: GameState,
  config: Config,
  random: Random,
): GameState {
  const { character, player } = state;
  const { hours, food, rest } = config.jail;
  const fed: PlayerState = {
    ...runDown(player, hours, config),
    food: Math.min(player.food + food, 100),
    rest: Math.min(player.rest + rest, 100),
  };
  const free: GameState = {
    ...state,
    character: { ...character, activity: { kind: "standing" } },
    player: fed,
  };
  return skipHours(free, hours, config, random);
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
    enemies: now.enemies.filter((enemy) => farFrom(enemy) <= EDGE),
  };
}
