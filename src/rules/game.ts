import type { Config } from "../config/config";
import {
  type CharacterState,
  type Direction,
  startCharacter,
  stepCharacter,
} from "./character";

/** Length of a step; a whole number, so that adding up steps brings no rounding errors. */
export const STEP_MS = 10;

export interface GameState {
  readonly character: CharacterState;
}

/** What the player wants during one step. */
export interface Actions {
  readonly walk: Direction | null;
}

export function startGame(): GameState {
  return { character: startCharacter() };
}

/** Returns the state one step later; the given state stays unchanged. */
export function step(
  state: GameState,
  actions: Actions,
  config: Config,
): GameState {
  return {
    character: stepCharacter(state.character, actions.walk, config, STEP_MS),
  };
}
