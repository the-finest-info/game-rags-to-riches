import type { Config } from "../config/config";
import type { Direction } from "./character";
import type { Actions, GameState } from "./game";
import { isOver } from "./survival";
import { MORNING } from "./time";

/** In cents, from the smallest to all there is. */
export const AMOUNTS: readonly number[] = [
  100,
  1000,
  10000,
  100000,
  1000000,
  Infinity,
];

/** Being at the counter of the bank. */
export interface Banking {
  readonly kind: "banking";
  /** Index in AMOUNTS. */
  readonly amount: number;
  /** The direction held in the last step; only a new one chooses another amount. */
  readonly walk: Direction | null;
}

export function startBanking(walk: Direction | null): Banking {
  return { kind: "banking", amount: AMOUNTS.length - 1, walk };
}

/** One step at the counter, except leaving it. */
export function stepBanking(
  state: GameState,
  activity: Banking,
  { walk, presses }: Actions,
): GameState {
  let { amount } = activity;
  if (walk !== null && walk !== activity.walk) {
    amount += walk === "left" ? -1 : 1;
    amount = Math.min(Math.max(amount, 0), AMOUNTS.length - 1);
  }
  let { moneyCents, bankCents } = state.player;
  if (presses.has("enter")) {
    const paidIn = Math.min(AMOUNTS[amount], moneyCents);
    moneyCents -= paidIn;
    bankCents += paidIn;
  }
  if (presses.has("pickUp")) {
    const takenOut = Math.min(AMOUNTS[amount], bankCents);
    moneyCents += takenOut;
    bankCents -= takenOut;
  }
  return {
    ...state,
    character: { ...state.character, activity: { ...activity, amount, walk } },
    player: { ...state.player, moneyCents, bankCents },
  };
}

/** Lets the money in the bank grow when a new day has begun. */
export function payInterest(state: GameState, config: Config): GameState {
  const { time, player } = state;
  if (time.hour !== MORNING || isOver(state)) {
    return state;
  }
  // In hundredths of a percent, so that there are no rounding errors.
  const rate = Math.round(config.bank.interestPercent * 100);
  const interest = Math.floor((player.bankCents * rate) / 10000);
  if (interest === 0) {
    return state;
  }
  return {
    ...state,
    player: { ...player, bankCents: player.bankCents + interest },
  };
}
