import type { Config } from "../config/config";
import {
  type CharacterState,
  type Direction,
  startCharacter,
  stepCharacter,
} from "./character";
import type { RoomKind } from "./cities";
import { type Item, placeItems } from "./items";
import { isOver } from "./survival";
import { startTime, stepTime, type TimeState } from "./time";

/** Length of a step; a whole number, so that adding up steps brings no rounding errors. */
export const STEP_MS = 10;

export interface PlayerState {
  /** Whole cents. */
  readonly moneyCents: number;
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
  /** Days at school so far. */
  readonly diplomaSteps: number;
  readonly degreeSteps: number;
}

/** Returns a number from 0 inclusive to 1 exclusive. */
export type Random = () => number;

export interface GameState {
  readonly time: TimeState;
  readonly character: CharacterState;
  /** What lies on the street. */
  readonly items: readonly Item[];
  readonly nextItemId: number;
  readonly player: PlayerState;
}

export type Press = "pickUp" | "enter" | "newGame";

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
    player: {
      ...belongings,
      haircutUntilDay: time.day + haircutDays,
      roomUntilDay: {},
      diplomaSteps: 0,
      degreeSteps: 0,
    },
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
  if (isOver(state)) {
    return actions.presses.has("newGame") ? startGame(config, random) : state;
  }
  // While the character sleeps, the clock stands still; waking up brings the morning.
  const isSleeping = state.character.activity.kind === "sleeping";
  const later = isSleeping ? state : stepTime(state, config, random, STEP_MS);
  const next = stepCharacter(later, actions, config, random, STEP_MS);
  // In the last moment only what saves the character still counts, a trade or sleep.
  return isOver(later) && isOver(next) ? later : next;
}
