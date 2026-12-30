// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { KEYS } from "../input/keyboard";
import { type GameState, type PlayerState, startGame } from "../rules/game";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { createEndView, type EndView } from "./end-view";

let container: HTMLElement;
let view: EndView;

beforeEach(() => {
  container = document.createElement("div");
  view = createEndView(container, KEYS, testConfig);
});

function game(player: Partial<PlayerState>): GameState {
  const state = startGame(testConfig, seededRandom());
  return {
    ...state,
    time: { ...state.time, day: 3, hour: 17 },
    player: { ...state.player, food: 50, rest: 50, alcohol: 0, ...player },
  };
}

const lines = () =>
  [...container.children].map(({ textContent }) => textContent);

describe("createEndView", () => {
  it.each([
    [{ food: 0 }, "You had no food left."],
    [{ rest: 0 }, "You had no rest left."],
    [{ food: 0, rest: 0 }, "You had no food and no rest left."],
  ])("tells for %j that %s", (player, reason) => {
    view.update(game(player));
    expect(lines()).toEqual([
      "Game over",
      reason,
      "Day 3, Wednesday, 5:00 pm",
      "Press N for a new game.",
    ]);
  });

  it("is empty before the end and in a new game", () => {
    view.update(game({}));
    expect(container.childNodes).toHaveLength(0);
    view.update(game({ food: 0 }));
    expect(lines()).toHaveLength(4);
    view.update(game({}));
    expect(container.childNodes).toHaveLength(0);
  });

  it("leaves an unchanged message alone", () => {
    const changes = new MutationObserver(() => undefined);
    changes.observe(container, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    view.update(game({}));
    expect(changes.takeRecords()).toEqual([]);
    view.update(game({ food: 0 }));
    expect(changes.takeRecords()).not.toEqual([]);
    view.update(game({ food: 0 }));
    expect(changes.takeRecords()).toEqual([]);
  });

  it("is read by screen readers and takes no focus", () => {
    for (const player of [{}, { food: 0 }]) {
      view.update(game(player));
      expect(container.getAttribute("role")).toBe("status");
      expect(container.hidden).toBe(false);
      expect(container.getAttribute("aria-hidden")).toBeNull();
      expect(
        container.querySelector("a, button, input, [tabindex]"),
      ).toBeNull();
    }
  });
});
