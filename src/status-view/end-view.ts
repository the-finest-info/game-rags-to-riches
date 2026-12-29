import type { GameState } from "../rules/game";
import { isOver } from "../rules/survival";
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
  // Screen readers read what appears in it.
  container.setAttribute("role", "status");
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

  let shown = "";
  return {
    update(state) {
      const lines = isOver(state) ? message(state) : [];
      const text = lines.join("\n");
      if (text === shown) {
        return;
      }
      shown = text;
      container.replaceChildren(
        ...lines.map((line) => {
          const element = container.ownerDocument.createElement("p");
          element.textContent = line;
          return element;
        }),
      );
    },
  };
}
