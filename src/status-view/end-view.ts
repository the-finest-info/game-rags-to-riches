import type { Config } from "../config/config";
import type { GameState } from "../rules/game";
import { hasEnded, isWon } from "../rules/survival";
import { createMessage } from "./message";
import { moneyText } from "./money-text";
import type { KeyHelp } from "./status-view";
import { clockText, dayText, daysText } from "./time-text";

export interface EndView {
  update(state: GameState): void;
}

/** Tells the end of the game; the container is empty before it. */
export function createEndView(
  container: HTMLElement,
  keys: readonly KeyHelp[],
  config: Config,
): EndView {
  const show = createMessage(container);
  const help = keys
    .filter(({ isForEnd }) => isForEnd)
    .map((key) => `Press ${key.label} for a ${key.help}.`);

  const lost = ({ player }: GameState): readonly string[] => {
    const missing = [
      ...(player.food === 0 ? ["no food"] : []),
      ...(player.rest === 0 ? ["no rest"] : []),
    ];
    return ["Game over", `You had ${missing.join(" and ")} left.`];
  };

  const won = ({ player, time }: GameState): readonly string[] => {
    const owned = moneyText(player.moneyCents + player.bankCents);
    return ["You are rich!", `You own ${owned} after ${daysText(time.day)}.`];
  };

  const message = (state: GameState): readonly string[] => {
    const { time } = state;
    return [
      ...(isWon(state, config) ? won(state) : lost(state)),
      `${dayText(time)}, ${clockText(time)}`,
      ...help,
    ];
  };

  return {
    update(state) {
      show(hasEnded(state, config) ? message(state) : []);
    },
  };
}
