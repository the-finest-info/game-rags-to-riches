// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createStatusView } from "../status-view/status-view";
import { testConfig } from "../testing/config";
import { createKeyboard, type Keyboard, KEYS } from "./keyboard";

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

describe("the leave key", () => {
  it("is in KEYS as ↓ for the profile", () => {
    const key = KEYS.find(({ name }) => name === "ArrowDown");
    expect(key).toMatchObject({
      name: "ArrowDown",
      label: "↓",
      isForProfile: true,
      action: { press: "leave" },
    });
  });

  it("counts ArrowDown once per press and does not scroll the page", () => {
    expect(send("keydown", "ArrowDown").defaultPrevented).toBe(true);
    expect([...keyboard.read().presses]).toEqual(["leave"]);
    expect([...keyboard.read().presses]).toEqual([]);

    const repeated = send("keydown", "ArrowDown", { repeat: true });
    expect(repeated.defaultPrevented).toBe(true);
    expect([...keyboard.read().presses]).toEqual([]);

    send("keyup", "ArrowDown");
    send("keydown", "ArrowDown");
    expect([...keyboard.read().presses]).toEqual(["leave"]);
  });

  it("keeps leave until read, also with a held walk or enter", () => {
    send("keydown", "ArrowRight");
    send("keydown", "ArrowUp");
    send("keydown", "ArrowDown");
    send("keyup", "ArrowDown");
    const actions = keyboard.read();
    expect(actions.walk).toBe("right");
    expect(actions.presses).toEqual(new Set(["enter", "leave"]));
  });

  it.each([{ ctrlKey: true }, { altKey: true }, { metaKey: true }])(
    "leaves ArrowDown with %j to the browser",
    (modifier) => {
      expect(send("keydown", "ArrowDown", modifier).defaultPrevented).toBe(
        false,
      );
      expect([...keyboard.read().presses]).toEqual([]);
    },
  );

  it("forgets leave on blur and clear", () => {
    send("keydown", "ArrowDown");
    target.dispatchEvent(new Event("blur"));
    expect([...keyboard.read().presses]).toEqual([]);

    send("keydown", "ArrowDown");
    keyboard.clear();
    expect([...keyboard.read().presses]).toEqual([]);
  });

  it("is left out of the status view help", () => {
    const container = document.createElement("div");
    createStatusView(container, KEYS, testConfig);
    expect(container.querySelector(".keys")?.textContent).toBe(
      "← → walk, ↑ go in or buy, Space pick up",
    );

    const custom = document.createElement("div");
    createStatusView(
      custom,
      [
        { label: "A", help: "act" },
        { label: "P", help: "profile only", isForProfile: true },
      ],
      testConfig,
    );
    expect(custom.querySelector(".keys")?.textContent).toBe("A act");
  });
});
