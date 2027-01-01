import type { Actions, Press } from "../rules/game";

interface Key {
  /** Name of the key in the browser, a letter as a small one. */
  readonly name: string;
  /** What the player sees: the key and what it does. */
  readonly label: string;
  readonly help: string;
  /** Has an effect when the game has ended. */
  readonly isForEnd?: boolean;
  /** Has an effect on the title screen. */
  readonly isForTitle?: boolean;
  /** Has an effect only while a job is looked at or at the counter of the bank. */
  readonly isForProfile?: boolean;
  /** Turns music or sound off and on, at any time after the title screen. */
  readonly isForSound?: boolean;
  /** A direction counts as long as the key is held, a press once. */
  readonly action:
    { readonly walk: NonNullable<Actions["walk"]> } | { readonly press: Press };
}

/** All keys of the game. */
export const KEYS: readonly Key[] = [
  { name: "ArrowLeft", label: "←", help: "walk", action: { walk: "left" } },
  { name: "ArrowRight", label: "→", help: "walk", action: { walk: "right" } },
  {
    name: "ArrowUp",
    label: "↑",
    help: "go in or buy",
    action: { press: "enter" },
  },
  {
    name: "ArrowDown",
    label: "↓",
    help: "leave",
    isForProfile: true,
    action: { press: "leave" },
  },
  { name: " ", label: "Space", help: "pick up", action: { press: "pickUp" } },
  {
    name: "n",
    label: "N",
    help: "new game",
    isForEnd: true,
    isForTitle: true,
    action: { press: "newGame" },
  },
  {
    name: "c",
    label: "C",
    help: "continue",
    isForTitle: true,
    action: { press: "continueGame" },
  },
  {
    name: "m",
    label: "M",
    help: "music",
    isForSound: true,
    action: { press: "toggleMusic" },
  },
  {
    name: "s",
    label: "S",
    help: "sound",
    isForSound: true,
    action: { press: "toggleSound" },
  },
];

export interface Keyboard {
  /** The actions for one step; each press is returned once. */
  read(): Actions;
  /** Forgets held keys and presses. */
  clear(): void;
}

interface Held {
  readonly name: string;
  readonly walk: NonNullable<Actions["walk"]>;
}

export function createKeyboard(target: Window): Keyboard {
  /** The held directions in the order in which they were pressed. */
  let held: readonly Held[] = [];
  let presses = new Set<Press>();

  const clear = () => {
    held = [];
    presses = new Set();
  };

  target.addEventListener("keydown", (event) => {
    const pressed =
      event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const key = KEYS.find(({ name }) => name === pressed);
    if (!key || event.ctrlKey || event.altKey || event.metaKey) {
      return;
    }
    event.preventDefault();
    if (event.repeat) {
      return;
    }
    const { name, action } = key;
    if ("walk" in action) {
      held = [
        ...held.filter((other) => other.name !== name),
        { name, walk: action.walk },
      ];
    } else {
      presses.add(action.press);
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

  return {
    read() {
      const actions = { walk: held.at(-1)?.walk ?? null, presses };
      presses = new Set();
      return actions;
    },
    clear,
  };
}
