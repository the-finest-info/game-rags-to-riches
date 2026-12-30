// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createKeyboard, KEYS, type Keyboard } from "./keyboard";

let target: Window;
let keyboard: Keyboard;

beforeEach(() => {
  const frame = document.createElement("iframe");
  document.body.append(frame);
  target = frame.contentWindow as Window;
  keyboard = createKeyboard(target);
});

afterEach(() => {
  document.body.replaceChildren();
});

function send(
  type: "keydown" | "keyup",
  key: string,
  init: KeyboardEventInit = {},
): KeyboardEvent {
  const event = new KeyboardEvent(type, { key, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

describe("title screen keys", () => {
  it.each(["c", "C"])(
    "continues a game once with %s and prevents scrolling",
    (key) => {
      expect(send("keydown", key).defaultPrevented).toBe(true);
      expect(send("keydown", key, { repeat: true }).defaultPrevented).toBe(
        true,
      );
      expect([...keyboard.read().presses]).toEqual(["continueGame"]);
      expect([...keyboard.read().presses]).toEqual([]);

      send("keyup", key);
      send("keydown", key);
      expect([...keyboard.read().presses]).toEqual(["continueGame"]);
    },
  );

  it.each([{ ctrlKey: true }, { altKey: true }, { metaKey: true }])(
    "leaves C with %j to the browser",
    (modifier) => {
      expect(send("keydown", "c", modifier).defaultPrevented).toBe(false);
      expect([...keyboard.read().presses]).toEqual([]);
    },
  );

  it("marks N and C with isForTitle and leaves the other keys unmarked", () => {
    const continueKey = KEYS.find(({ name }) => name === "c");
    expect(continueKey).toEqual({
      name: "c",
      label: "C",
      help: "continue",
      isForTitle: true,
      action: { press: "continueGame" },
    });

    const newGameKey = KEYS.find(({ name }) => name === "n");
    expect(newGameKey).toEqual({
      name: "n",
      label: "N",
      help: "new game",
      isForEnd: true,
      isForTitle: true,
      action: { press: "newGame" },
    });

    const others = KEYS.filter(({ name }) => name !== "c" && name !== "n");
    for (const key of others) {
      expect(key.isForTitle).toBeUndefined();
    }
  });
});
