import type { SoundName } from "../assets/sounds";
import type { Config } from "../config/config";
import type { CharacterState, Entering, Inside } from "../rules/character";
import type { EnemyKind } from "../rules/enemies";
import type { GameState } from "../rules/game";
import { type Refusal, refusals } from "../rules/jobs";
import { cityAt, distance, isFrontVisible, VIEW_WIDTH } from "../rules/map";
import { isStreetVisible } from "../rules/news";
import { isOpen } from "../rules/places";
import { hasEnded, isWon } from "../rules/survival";

/** The loops that are heard in a state, each with the share of its loudness, above 0 to 1 (TS-13.2). */
export function loopsOf(
  state: GameState,
  config: Config,
): ReadonlyMap<SoundName, number> {
  const loops = new Map<SoundName, number>();
  if (hasEnded(state, config)) {
    return loops;
  }
  const { character, pedestrians, time } = state;
  const { activity, x } = character;
  if (activity.kind === "walking") {
    loops.set("steps", 1);
  }
  if (isAtDog(activity) && !hasFedDog(activity)) {
    loops.set("dog-angry", 1);
  }
  if (activity.kind === "riding") {
    loops.set("subway", 1);
  }
  for (const { kind, mode, hasChased } of state.enemies) {
    if (mode === "chasing") {
      loops.set(`${SOUND_NAMES[kind]}-chase`, 1);
    }
    // Missing in a game that was saved before the enemies were heard.
    if (hasChased) {
      loops.set(`${SOUND_NAMES[kind]}-steps`, 1);
    }
  }
  if (!isStreetVisible(state)) {
    return loops;
  }
  if (cityAt(x)) {
    const seen = pedestrians.filter(
      (pedestrian) => Math.abs(distance(x, pedestrian.x)) <= VIEW_WIDTH / 2,
    ).length;
    if (seen > 0) {
      const share = Math.min(seen / FULL_STREET, 1);
      loops.set("murmur", share);
      loops.set("pedestrian-steps", share);
    }
  } else {
    loops.set("wind", 1);
  }
  if (isFrontVisible("owlBar", x) && isOpen("bar", time, config)) {
    loops.set("bar", 1);
  }
  if (isFrontVisible("music", x)) {
    loops.set("music-hall", 1);
  }
  return loops;
}

/** The single sounds that a step makes. */
export function soundsBetween(
  before: GameState | null,
  after: GameState,
  config: Config,
): readonly SoundName[] {
  if (!before || hasEnded(before, config)) {
    return [];
  }
  if (hasEnded(after, config)) {
    return [isWon(after, config) ? "fanfare" : "game-over"];
  }
  const sounds: SoundName[] = [];
  const from = before.character.activity;
  const to = after.character.activity;
  if (to.kind !== from.kind) {
    if (to.kind === "entering" || to.kind === "boarding") {
      sounds.push("go-in");
    }
    if (isAtDog(to) && hasFedDog(to)) {
      sounds.push("dog-happy");
    }
  }
  const isOnStreet = to.kind === "standing" || to.kind === "walking";
  if (isOnStreet && isBehindDoor(from)) {
    sounds.push(soundOf(reasonToLeave(before, config)));
  }
  sounds.push(...soundsOfEnemies(before, after));
  return sounds;
}

/** The first part of the names of their sounds. */
const SOUND_NAMES = {
  robber: "robber",
  police: "police",
  taxCollector: "tax-collector",
} as const satisfies Record<EnemyKind, string>;

/** Catching the character and running away, at most once for each enemy. */
function soundsOfEnemies(
  before: GameState,
  after: GameState,
): readonly SoundName[] {
  const sounds: SoundName[] = [];
  const runners = new Set<EnemyKind>();
  // Of each kind there is one at most.
  for (const { kind, mode } of after.enemies) {
    const wasChasing = before.enemies.some(
      (enemy) => enemy.kind === kind && enemy.mode === "chasing",
    );
    if (wasChasing && mode !== "chasing") {
      runners.add(kind);
    }
  }
  for (const item of after.news.items) {
    // The same object, because two robberies can be equal.
    if (before.news.items.includes(item)) {
      continue;
    }
    if (item.kind === "jailed") {
      sounds.push("police-catches");
    } else if (item.kind === "robbed") {
      sounds.push(`${SOUND_NAMES[item.by]}-catches`);
      runners.add(item.by);
    }
  }
  for (const kind of runners) {
    sounds.push(`${SOUND_NAMES[kind]}-runs`);
  }
  return sounds;
}

type Activity = CharacterState["activity"];

/** So many pedestrians are as loud as it gets. */
const FULL_STREET = 4;

function isAtDog(activity: Activity): activity is Entering | Inside {
  return (
    (activity.kind === "entering" || activity.kind === "inside") &&
    activity.place === "junkyard"
  );
}

function hasFedDog(activity: Entering | Inside): boolean {
  return activity.kind === "inside" && activity.traded;
}

/** Whether the character comes out of a door when the activity ends. */
function isBehindDoor({ kind }: Activity): boolean {
  switch (kind) {
    case "inside":
    case "reading":
    case "banking":
    case "sleeping":
    case "working":
    case "riding":
      return true;
    default:
      return false;
  }
}

/** Why the character is sent away, if it is; of several reasons the first. */
function reasonToLeave(
  state: GameState,
  config: Config,
): Refusal | null | undefined {
  const { activity } = state.character;
  switch (activity.kind) {
    case "inside":
      return activity.refusal;
    case "reading":
      return refusals(activity.place, state, config)[0];
    default:
      return null;
  }
}

function soundOf(reason: Refusal | null | undefined): SoundName {
  switch (reason) {
    case "noMoney":
      return "no-money";
    case "drunk":
      return "drunk";
    case "noHaircut":
      return "unshaved";
    default:
      return "come-out";
  }
}
