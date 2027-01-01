import type { Config } from "../config/config";
import type { GameState, PlayerState } from "./game";

/** Less than this is only a rounding error; it must keep nobody alive. */
export const EMPTY_BELOW = 1e-9;

/** What is left of a value when some of it is taken away. */
export function without(value: number, loss: number): number {
  const rest = value - loss;
  return rest < EMPTY_BELOW ? 0 : rest;
}

/** What is left of a value after some hours if a full one lasts for fullHours. */
function left(value: number, hours: number, fullHours: number): number {
  return without(value, (100 * hours) / fullHours);
}

/** For how long the alcohol stays above the level that makes drunk. */
function drunkHours({ alcohol }: PlayerState, config: Config): number {
  const above = Math.max(alcohol - config.drunk.aboveAlcohol, 0);
  return (above * config.runDown.fullAlcoholHours) / 100;
}

/** The player after some hours of the game, or a part of one. Nobody gets tired while drunk. */
export function runDown(
  player: PlayerState,
  hours: number,
  config: Config,
): PlayerState {
  const { fullFoodHours, fullRestHours, fullAlcoholHours } = config.runDown;
  const soberHours = Math.max(hours - drunkHours(player, config), 0);
  return {
    ...player,
    food: left(player.food, hours, fullFoodHours),
    rest: left(player.rest, soberHours, fullRestHours),
    alcohol: left(player.alcohol, hours, fullAlcoholHours),
  };
}

export function isDrunk({ alcohol }: PlayerState, { drunk }: Config): boolean {
  return alcohol > drunk.aboveAlcohol;
}

/**
 * Whether the character has nothing left to live on. Only sleep with food lets it live without rest and
 * alcohol.
 */
export function isOver({ character, player }: GameState): boolean {
  if (player.alcohol > 0) {
    return false;
  }
  const isAsleep = character.activity.kind === "sleeping";
  return player.food === 0 || (player.rest === 0 && !isAsleep);
}

/** Whether the player owns enough; losing comes before winning. */
export function isWon(state: GameState, { goal }: Config): boolean {
  const { moneyCents, bankCents } = state.player;
  return !isOver(state) && moneyCents + bankCents >= goal.moneyCents;
}

/** Whether only a new game can go on. */
export function hasEnded(state: GameState, config: Config): boolean {
  return isOver(state) || isWon(state, config);
}
