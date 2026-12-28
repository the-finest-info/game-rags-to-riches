import type { Actions } from "../rules/game";

interface Key {
  /** Name of the key in the browser. */
  readonly name: string;
  /** What the player sees: the key and what it does. */
  readonly label: string;
  readonly help: string;
  readonly walk: NonNullable<Actions["walk"]>;
}

/** All keys of the game. */
export const KEYS: readonly Key[] = [
  { name: "ArrowLeft", label: "←", help: "walk", walk: "left" },
  { name: "ArrowRight", label: "→", help: "walk", walk: "right" },
];

export interface Keyboard {
  /** The actions for one step. */
  read(): Actions;
}

export function createKeyboard(target: Window): Keyboard {
  /** The held keys in the order in which they were pressed. */
  let held: readonly Key[] = [];

  const clear = () => {
    held = [];
  };

  target.addEventListener("keydown", (event) => {
    const key = KEYS.find(({ name }) => name === event.key);
    if (!key || event.ctrlKey || event.altKey || event.metaKey) {
      return;
    }
    event.preventDefault();
    if (!event.repeat) {
      held = [...held.filter((other) => other !== key), key];
    }
  });

  target.addEventListener("keyup", (event) => {
    if (event.key === "Meta") {
      // macOS does not report keys that are released while Meta is held.
      clear();
    }
    held = held.filter(({ name }) => name !== event.key);
  });

  // The release of a key is not reported while the window has no focus.
  target.addEventListener("blur", clear);

  return { read: () => ({ walk: held.at(-1)?.walk ?? null }) };
}
