// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createKeyboard, type Keyboard } from "./keyboard";

let target: Window;
let keyboard: Keyboard;

beforeEach(() => {
  // A window of its own, so that no listener of another test hears the events.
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

describe("createKeyboard", () => {
  it("walks nowhere without a key", () => {
    expect(keyboard.read()).toMatchObject({ walk: null });
  });

  it.each([
    ["ArrowLeft", "left"],
    ["ArrowRight", "right"],
  ])("walks while %s is held", (key, walk) => {
    send("keydown", key);
    expect(keyboard.read()).toMatchObject({ walk });
    expect(keyboard.read()).toMatchObject({ walk });
    send("keyup", key);
    expect(keyboard.read()).toMatchObject({ walk: null });
  });

  it("follows the direction pressed last and returns to the other", () => {
    send("keydown", "ArrowLeft");
    send("keydown", "ArrowRight");
    expect(keyboard.read().walk).toBe("right");
    send("keyup", "ArrowRight");
    expect(keyboard.read().walk).toBe("left");
  });

  it("keeps the last direction when the first is released", () => {
    send("keydown", "ArrowLeft");
    send("keydown", "ArrowRight");
    send("keyup", "ArrowLeft");
    expect(keyboard.read().walk).toBe("right");
  });

  it("takes a repeated event for no new press but does not scroll", () => {
    send("keydown", "ArrowLeft");
    send("keydown", "ArrowRight");
    const repeated = send("keydown", "ArrowLeft", { repeat: true });
    expect(repeated.defaultPrevented).toBe(true);
    expect(keyboard.read().walk).toBe("right");
  });

  it("does not scroll the page and leaves other keys alone", () => {
    expect(send("keydown", "ArrowLeft").defaultPrevented).toBe(true);
    expect(send("keydown", "Tab").defaultPrevented).toBe(false);
  });

  it.each([{ ctrlKey: true }, { altKey: true }, { metaKey: true }])(
    "leaves a key with %j to the browser but still releases it",
    (modifier) => {
      expect(send("keydown", "ArrowLeft", modifier).defaultPrevented).toBe(
        false,
      );
      expect(keyboard.read().walk).toBeNull();
      send("keydown", "ArrowRight");
      send("keyup", "ArrowRight", modifier);
      expect(keyboard.read().walk).toBeNull();
    },
  );

  it("forgets held keys when Meta is released", () => {
    // macOS does not report the release of a key while Meta is held.
    send("keydown", "ArrowRight");
    send("keyup", "Meta");
    expect(keyboard.read().walk).toBeNull();
  });

  it("forgets held keys when the window loses the focus", () => {
    send("keydown", "ArrowRight");
    target.dispatchEvent(new Event("blur"));
    expect(keyboard.read().walk).toBeNull();
  });

  it.each([
    [" ", "pickUp"],
    ["ArrowUp", "enter"],
  ])("counts %j once per press and does not scroll the page", (key, press) => {
    expect(send("keydown", key).defaultPrevented).toBe(true);
    expect([...keyboard.read().presses]).toEqual([press]);
    expect([...keyboard.read().presses]).toEqual([]);

    const repeated = send("keydown", key, { repeat: true });
    expect(repeated.defaultPrevented).toBe(true);
    expect([...keyboard.read().presses]).toEqual([]);

    send("keyup", key);
    send("keydown", key);
    expect([...keyboard.read().presses]).toEqual([press]);
  });

  it("keeps a press until it is read, also when the key is released", () => {
    send("keydown", " ");
    send("keyup", " ");
    expect([...keyboard.read().presses]).toEqual(["pickUp"]);
  });

  it.each(["n", "N"])("starts a new game once with %s", (key) => {
    send("keydown", key);
    send("keydown", key, { repeat: true });
    expect([...keyboard.read().presses]).toEqual(["newGame"]);
    send("keydown", key, { repeat: true });
    expect([...keyboard.read().presses]).toEqual([]);
  });

  it("keeps walking when Space is pressed", () => {
    send("keydown", "ArrowRight");
    send("keydown", " ");
    expect(keyboard.read().walk).toBe("right");
  });

  it("forgets a press when the window loses the focus", () => {
    send("keydown", " ");
    target.dispatchEvent(new Event("blur"));
    expect([...keyboard.read().presses]).toEqual([]);
  });

  it("forgets held keys and presses when it is cleared", () => {
    send("keydown", "ArrowRight");
    send("keydown", " ");
    keyboard.clear();
    expect(keyboard.read()).toEqual({ walk: null, presses: new Set() });
  });
});
