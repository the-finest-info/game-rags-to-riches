// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { createKeyboard, KEYS } from "../input/keyboard";
import { startGame } from "../rules/game";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { createEndView } from "./end-view";
import { createStatusView } from "./status-view";
import { createTitleView } from "./title-view";

describe("sound keys and help", () => {
  it("shows sound-keys and sound-off in all four states and keeps M and S out of .keys", () => {
    const container = document.createElement("div");
    const view = createStatusView(container, KEYS, testConfig);
    const state = startGame(testConfig, seededRandom());

    const keysText = container.querySelector(".keys")?.textContent ?? "";
    expect(keysText).not.toContain("music");
    expect(keysText).not.toContain("sound");

    // Without settings: everything on.
    view.update(state);
    expect(container.querySelector(".sound-keys")?.textContent).toBe(
      "M music off, S sound off",
    );
    expect(container.querySelector(".sound-off")?.textContent).toBe("");

    const cases = [
      {
        settings: { isMusicOff: false, isSoundOff: false },
        help: "M music off, S sound off",
        badge: "",
      },
      {
        settings: { isMusicOff: true, isSoundOff: false },
        help: "M music on, S sound off",
        badge: "MUSIC OFF",
      },
      {
        settings: { isMusicOff: false, isSoundOff: true },
        help: "M music off, S sound on",
        badge: "SOUND OFF",
      },
      {
        settings: { isMusicOff: true, isSoundOff: true },
        help: "M music on, S sound on",
        badge: "SOUND OFF",
      },
    ] as const;

    for (const { settings, help, badge } of cases) {
      view.update(state, settings);
      expect(container.querySelector(".sound-keys")?.textContent).toBe(help);
      expect(container.querySelector(".sound-off")?.textContent).toBe(badge);
    }
  });

  it("leaves M and S out of the title view and the end view", () => {
    const titleContainer = document.createElement("div");
    const title = createTitleView(
      titleContainer,
      KEYS,
      testConfig,
      "title.png",
    );
    title.show(null);
    const titleText = titleContainer.textContent ?? "";
    expect(titleText).not.toContain("music");
    expect(titleText).not.toContain("sound");

    const endContainer = document.createElement("div");
    const end = createEndView(endContainer, KEYS, testConfig);
    const base = startGame(testConfig, seededRandom());
    end.update({ ...base, player: { ...base.player, food: 0, alcohol: 0 } });
    const endText = endContainer.textContent ?? "";
    expect(endText).not.toContain("music");
    expect(endText).not.toContain("sound");
  });

  it("defines M and S with isForSound in KEYS and returns each press once from createKeyboard", () => {
    const soundKeys = KEYS.filter((key) => key.isForSound);
    expect(soundKeys.map(({ label }) => label)).toEqual(["M", "S"]);

    const keyboard = createKeyboard(window);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "m" }));
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "m", repeat: true }),
    );
    expect(keyboard.read().presses).toEqual(new Set(["toggleMusic"]));
    expect(keyboard.read().presses).toEqual(new Set());

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "S" }));
    expect(keyboard.read().presses).toEqual(new Set(["toggleSound"]));
    expect(keyboard.read().presses).toEqual(new Set());
  });
});
