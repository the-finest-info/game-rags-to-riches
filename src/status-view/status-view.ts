import type { GameState } from "../rules/game";
import { cityAt } from "../rules/map";

interface KeyHelp {
  readonly label: string;
  readonly help: string;
}

export interface StatusView {
  update(state: GameState): void;
}

/** Keys that do the same are shown together, e.g. "← → walk". */
function keyHelp(keys: readonly KeyHelp[]): string {
  const labels = new Map<string, string[]>();
  for (const { label, help } of keys) {
    labels.set(help, [...(labels.get(help) ?? []), label]);
  }
  return [...labels]
    .map(([help, all]) => `${all.join(" ")} ${help}`)
    .join(", ");
}

export function createStatusView(
  container: HTMLElement,
  keys: readonly KeyHelp[],
): StatusView {
  const add = (className: string) => {
    const element = container.ownerDocument.createElement("p");
    element.className = className;
    container.append(element);
    return element;
  };
  const city = add("city");
  add("keys").textContent = keyHelp(keys);

  return {
    update({ character }) {
      const name = cityAt(character.x)?.name ?? "";
      if (city.textContent !== name) {
        city.textContent = name;
      }
    },
  };
}
