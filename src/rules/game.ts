import type { Config } from "../config/config";
import {
  type CharacterState,
  type Direction,
  startCharacter,
  stepCharacter,
} from "./character";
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
  /** Days at school so far. */
  readonly diplomaSteps: number;
  readonly degreeSteps: number;
}

export interface GameState {
  readonly time: TimeState;
  readonly character: CharacterState;
  readonly player: PlayerState;
}

/** What the player wants during one step. */
export interface Actions {
  readonly walk: Direction | null;
}

export function startGame(config: Config): GameState {
  return {
    time: startTime(),
    character: startCharacter(),
    player: { ...config.start, diplomaSteps: 0, degreeSteps: 0 },
  };
}

/** Returns the state one step later; the given state stays unchanged. */
export function step(
  state: GameState,
  actions: Actions,
  config: Config,
): GameState {
  return {
    ...state,
    time: stepTime(state.time, config, STEP_MS),
    character: stepCharacter(state.character, actions.walk, config, STEP_MS),
  };
}
