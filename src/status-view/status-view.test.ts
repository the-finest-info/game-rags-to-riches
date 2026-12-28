// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { KEYS } from "../input/keyboard";
import { type GameState, startGame } from "../rules/game";
import { LINE_LENGTH } from "../rules/map";
import { createStatusView, type StatusView } from "./status-view";

let container: HTMLElement;
let view: StatusView;

beforeEach(() => {
  container = document.createElement("div");
  view = createStatusView(container, KEYS);
});

function at(x: number): GameState {
  const state = startGame();
  return { ...state, character: { ...state.character, x } };
}

function city(): Element {
  const element = container.querySelector(".city");
  if (!element) {
    throw new Error("the status view has no city");
  }
  return element;
}

describe("createStatusView", () => {
  it("shows the name of the city, and none on open land", () => {
    view.update(startGame());
    expect(city().textContent).toBe("South City");
    view.update(at(LINE_LENGTH - 1));
    expect(city().textContent).toBe("");
  });

  it("shows every key with what it does", () => {
    const help = container.querySelector(".keys")?.textContent;
    for (const key of KEYS) {
      expect(help).toContain(key.label);
      expect(help).toContain(key.help);
    }
    expect(help).toBe("← → walk");
  });

  it("leaves an unchanged element alone", () => {
    view.update(at(100));
    const text = city().firstChild;
    view.update(at(101));
    expect(city().firstChild).toBe(text);
  });

  it("takes no focus", () => {
    expect(container.querySelector("a, button, input, [tabindex]")).toBeNull();
  });
});
