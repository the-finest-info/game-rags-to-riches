import type { Config } from "../config/config";
import {
  type CharacterState,
  type Direction,
  startCharacter,
  stepCharacter,
} from "./character";
import { type Career, NO_CAREER } from "./career";
import type { RoomKind } from "./cities";
import { type Enemy, sendEnemies, stepEnemies } from "./enemies";
import { type Item, placeItems } from "./items";
import type { JobsDone } from "./jobs";
import { type News, NO_NEWS, stepNews } from "./news";
import { type Learned, NOTHING_LEARNED } from "./school";
import { type Pedestrian, stepPedestrians } from "./pedestrians";
import { hasEnded, isOver, isWon } from "./survival";
import { startTime, stepTime, type TimeState } from "./time";

/** Length of a step; a whole number, so that adding up steps brings no rounding errors. */
export const STEP_MS = 10;

export interface PlayerState {
  /** Whole cents, the cash only. */
  readonly moneyCents: number;
  readonly bankCents: number;
  readonly bottles: number;
  readonly tickets: number;
  /** 0 to 100, as rest and alcohol. */
  readonly food: number;
  readonly rest: number;
  readonly alcohol: number;
  /** What the dog of the junkyard likes. */
  readonly bones: number;
  /** The first day without the haircut. */
  readonly haircutUntilDay: number;
  /** The first day without the room, for each house where one was rented. */
  readonly roomUntilDay: Readonly<Partial<Record<RoomKind, number>>>;
  /** Irregular jobs of the last day on which one was done. */
  readonly jobsDone: JobsDone;
  /** Days at the high school so far. */
  readonly diplomaSteps: number;
  /** Weeks at the college that count. */
  readonly degreeSteps: number;
  readonly learned: Learned;
  /** The regular jobs. */
  readonly career: Career;
}

/** Returns a number from 0 inclusive to 1 exclusive. */
export type Random = () => number;

export interface GameState {
  readonly time: TimeState;
  readonly character: CharacterState;
  /** What lies on the street. */
  readonly items: readonly Item[];
  readonly nextItemId: number;
  /** Who is on the street besides the character. */
  readonly enemies: readonly Enemy[];
  /** Harmless; nothing else in the rules depends on them. */
  readonly pedestrians: readonly Pedestrian[];
  readonly player: PlayerState;
  readonly news: News;
}

/** What a key can ask for once; the rules ignore "continueGame", which is for the title screen, and both toggles. */
export type Press =
  | "pickUp"
  | "enter"
  | "newGame"
  | "leave"
  | "continueGame"
  | "toggleMusic"
  | "toggleSound";

/** What the player wants during one step. */
export interface Actions {
  /** Held. */
  readonly walk: Direction | null;
  /** Once per key press. */
  readonly presses: ReadonlySet<Press>;
}

export function startGame(config: Config, random: Random): GameState {
  const { haircutDays, ...belongings } = config.start;
  const time = startTime();
  const state: GameState = {
    time,
    character: startCharacter(),
    items: [],
    nextItemId: 1,
    enemies: [],
    pedestrians: [],
    player: {
      ...belongings,
      haircutUntilDay: time.day + haircutDays,
      roomUntilDay: {},
      jobsDone: { day: time.day, jobs: [] },
      learned: NOTHING_LEARNED,
      career: NO_CAREER,
    },
    news: NO_NEWS,
  };
  return placeItems(state, config, random);
}

/** Returns the state one step later; the given state stays unchanged. */
export function step(
  state: GameState,
  actions: Actions,
  config: Config,
  random: Random,
): GameState {
  if (hasEnded(state, config)) {
    return actions.presses.has("newGame") ? startGame(config, random) : state;
  }
  const seen = stepNews(state, config, STEP_MS);
  // In sleep, in jail and at work the clock stands still; their end skips the time.
  const { kind } = state.character.activity;
  const later =
    kind === "sleeping" || kind === "jailed" || kind === "working"
      ? seen
      : stepTime(seen, config, random, STEP_MS);
  if (isWon(later, config)) {
    return later;
  }
  const next = stepCharacter(later, actions, config, random, STEP_MS);
  // In the last moment only what saves the character still counts, a trade or sleep.
  const after = isOver(later) && isOver(next) ? later : next;
  if (hasEnded(after, config)) {
    return after;
  }
  const isNewHour =
    later.time.hour !== seen.time.hour || later.time.day !== seen.time.day;
  const sent = isNewHour ? sendEnemies(after, config, random) : after;
  const moved = stepEnemies(sent, config, STEP_MS);
  return stepPedestrians(moved, config, random, STEP_MS);
}
