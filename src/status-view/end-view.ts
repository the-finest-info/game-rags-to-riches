import type { GameState } from "../rules/game";
import { isOver } from "../rules/survival";
import { createMessage } from "./message";
import type { KeyHelp } from "./status-view";
import { clockText, dayText } from "./time-text";

export interface EndView {
  update(state: GameState): void;
}

/** Tells the end of the game; the container is empty before it. */
export function createEndView(
  container: HTMLElement,
  keys: readonly KeyHelp[],
): EndView {
  const show = createMessage(container);
  const help = keys
    .filter(({ isForEnd }) => isForEnd)
    .map((key) => `Press ${key.label} for a ${key.help}.`);

  const message = ({ player, time }: GameState): readonly string[] => {
    const missing = [
      ...(player.food === 0 ? ["no food"] : []),
      ...(player.rest === 0 ? ["no rest"] : []),
    ];
    return [
      "Game over",
      `You had ${missing.join(" and ")} left.`,
      `${dayText(time)}, ${clockText(time)}`,
      ...help,
    ];
  };

  return {
    update(state) {
      show(isOver(state) ? message(state) : []);
    },
  };
}
