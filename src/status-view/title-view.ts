import type { Config } from "../config/config";
import type { GameState } from "../rules/game";
import { moneyText } from "./money-text";
import { type KeyHelp, keyHelp } from "./status-view";
import { dayText } from "./time-text";

export interface TitleView {
  /** The saved game is offered if there is one. */
  show(saved: GameState | null): void;
  close(): void;
}

/** The title screen; it covers the other elements of the game. */
export function createTitleView(
  container: HTMLElement,
  keys: readonly KeyHelp[],
  config: Config,
  /** Address of the title picture. */
  picture: string,
): TitleView {
  const page = container.ownerDocument;
  const goal = moneyText(config.goal.moneyCents).replace(/\.00$/, "");

  /** E.g. "C continue: Day 12, Friday, N new game". */
  const choices = (saved: GameState | null): string => {
    const forTitle = keys.filter(({ isForTitle }) => isForTitle);
    const start = forTitle.filter(({ isForEnd }) => isForEnd);
    const goOn = forTitle.filter(({ isForEnd }) => !isForEnd);
    return [
      ...(saved
        ? goOn.map((key) => `${key.label} ${key.help}: ${dayText(saved.time)}`)
        : []),
      ...start.map(({ label, help }) => `${label} ${help}`),
    ].join(", ");
  };

  const coverOthers = (isCovered: boolean) => {
    for (const other of container.parentElement?.children ?? []) {
      if (other !== container) {
        other.toggleAttribute("inert", isCovered);
      }
    }
  };

  return {
    show(saved) {
      const image = page.createElement("img");
      image.src = picture;
      image.alt = "Rags to Riches";
      const text = page.createElement("div");
      const lines = [
        `Own ${goal} in as few days as possible.`,
        keyHelp(keys),
        choices(saved),
      ];
      for (const line of lines) {
        const element = page.createElement("p");
        element.textContent = line;
        text.append(element);
      }
      container.replaceChildren(image, text);
      container.hidden = false;
      coverOthers(true);
    },
    close() {
      coverOthers(false);
      container.replaceChildren();
      container.hidden = true;
    },
  };
}
