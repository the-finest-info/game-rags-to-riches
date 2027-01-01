// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { KEYS } from "../input/keyboard";
import { type GameState, startGame } from "../rules/game";
import { LINE_LENGTH } from "../rules/map";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { createStatusView, type StatusView } from "./status-view";

let container: HTMLElement;
let view: StatusView;

beforeEach(() => {
  container = document.createElement("div");
  view = createStatusView(container, KEYS, testConfig);
});

function at(x: number): GameState {
  const state = startGame(testConfig, seededRandom());
  return { ...state, character: { ...state.character, x } };
}

function find(selector: string): Element {
  const element = container.querySelector(selector);
  if (!element) {
    throw new Error(`the status view has no ${selector}`);
  }
  return element;
}

const city = () => find(".city");

/** The text of an element with single spaces, as the player reads it. */
const text = (selector: string) =>
  find(selector).textContent?.replace(/\s+/g, " ").trim();

describe("createStatusView", () => {
  it("shows the name of the city, and none on open land", () => {
    view.update(startGame(testConfig, seededRandom()));
    expect(city().textContent).toBe("South City");
    view.update(at(LINE_LENGTH - 1));
    expect(city().textContent).toBe("");
  });

  it("shows every key of the character with what it does", () => {
    const help = container.querySelector(".keys")?.textContent;
    for (const key of KEYS.filter(
      (one) =>
        !one.isForEnd &&
        !one.isForTitle &&
        !one.isForProfile &&
        !one.isForSound,
    )) {
      expect(help).toContain(key.label);
      expect(help).toContain(key.help);
    }
    expect(help).toBe("← → walk, ↑ go in or buy, Space pick up");
  });

  it("leaves an unchanged element alone", () => {
    view.update(at(100));
    const changes = new MutationObserver(() => undefined);
    changes.observe(container, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    view.update(at(101));
    expect(changes.takeRecords()).toEqual([]);
    const state = at(101);
    view.update({ ...state, player: { ...state.player, bottles: 2 } });
    const targets = changes.takeRecords().map(({ target }) => target);
    expect(new Set(targets)).toEqual(new Set([find(".bottles .value")]));
  });

  it("shows every value of the player with its label", () => {
    const state = startGame(testConfig, seededRandom());
    view.update({
      ...state,
      player: { ...state.player, bones: 7, diplomaSteps: 2, degreeSteps: 1 },
    });
    expect(text(".money")).toBe("Cash $2.00");
    expect(text(".bottles")).toBe("Bottles 1");
    expect(text(".tickets")).toBe("Subway tickets 3");
    expect(text(".bones")).toBe("Bones 7");
    expect(text(".high-school")).toBe("High school 2/5");
    expect(text(".college")).toBe("College 1/3");
  });

  it.each([
    ["Food", 25],
    ["Rest", 40],
    ["Alcohol", 5],
  ])("shows %s as a meter from 0 to 100", (label, value) => {
    view.update(startGame(testConfig, seededRandom()));
    const element = [...container.querySelectorAll("label")].find(
      (candidate) => candidate.textContent?.trim() === label,
    );
    const meter = element?.querySelector("meter");
    expect(meter?.getAttribute("min")).toBe("0");
    expect(meter?.getAttribute("max")).toBe("100");
    expect(meter?.getAttribute("value")).toBe(String(value));
  });

  it.each([
    [24.000001, "25"],
    [0.001, "1"],
    [0, "0"],
    [100, "100"],
  ])("rounds a meter with %d percent up to %s", (value, expected) => {
    const state = startGame(testConfig, seededRandom());
    const player = {
      ...state.player,
      food: value,
      rest: value,
      alcohol: value,
    };
    view.update({ ...state, player });
    for (const name of ["food", "rest", "alcohol"]) {
      expect(find(`.${name} meter`).getAttribute("value")).toBe(expected);
    }
  });

  it("leaves a meter alone while the percent stays the same", () => {
    const state = startGame(testConfig, seededRandom());
    const show = (food: number) =>
      view.update({ ...state, player: { ...state.player, food } });
    show(24.9);
    const changes = new MutationObserver(() => undefined);
    changes.observe(container, { attributes: true, subtree: true });
    show(24.1);
    expect(changes.takeRecords()).toEqual([]);
    show(24);
    expect(changes.takeRecords()).toHaveLength(1);
  });

  it.each([
    [0, "$0.00"],
    [5, "$0.05"],
    [123450, "$1,234.50"],
    [100000000, "$1,000,000.00"],
  ])("shows %d cents as %s", (moneyCents, expected) => {
    const state = startGame(testConfig, seededRandom());
    view.update({ ...state, player: { ...state.player, moneyCents } });
    expect(text(".money")).toBe(`Cash ${expected}`);
  });

  it.each([
    [7, "7:00 am"],
    [12, "12:00 pm"],
    [20, "8:00 pm"],
    [0, "12:00 am"],
  ])("shows hour %d as %s", (hour, expected) => {
    const state = startGame(testConfig, seededRandom());
    view.update({
      ...state,
      time: { day: 3, hour, elapsedMs: 0, playedMs: 0 },
    });
    expect(text(".clock")).toBe(expected);
    expect(text(".day")).toBe("Day 3, Wednesday");
  });

  it("shows every day of the week", () => {
    const state = startGame(testConfig, seededRandom());
    const days = Array.from({ length: 8 }, (_, i) => {
      view.update({ ...state, time: { ...state.time, day: i + 1 } });
      return text(".day");
    });
    expect(days).toEqual([
      "Day 1, Monday",
      "Day 2, Tuesday",
      "Day 3, Wednesday",
      "Day 4, Thursday",
      "Day 5, Friday",
      "Day 6, Saturday",
      "Day 7, Sunday",
      "Day 8, Monday",
    ]);
  });

  it("keeps showing everything while the character is inside", () => {
    const state = startGame(testConfig, seededRandom());
    view.update(state);
    const outside = container.innerHTML;
    const activity = {
      kind: "inside",
      elapsedMs: 0,
      durationMs: 2000,
      place: "allNightStore",
      traded: true,
      refusal: null,
    } as const;
    const inside = { ...state, character: { ...state.character, activity } };
    view.update(inside);
    expect(container.innerHTML).toBe(outside);
    view.update({ ...inside, time: { ...state.time, hour: 8 } });
    expect(text(".clock")).toBe("8:00 am");
  });

  it("names no city during a ride and keeps showing everything else", () => {
    const state = startGame(testConfig, seededRandom());
    view.update(state);
    const others = () =>
      [...container.children]
        .filter((element) => element !== city())
        .map((element) => element.outerHTML);
    const before = others();
    const show = (kind: "boarding" | "riding", hour: number) => {
      const activity = {
        kind,
        elapsedMs: 0,
        durationMs: 1000,
        to: "West City",
      } as const;
      view.update({
        ...state,
        time: { ...state.time, hour },
        character: { ...state.character, activity },
      });
    };
    show("boarding", 7);
    expect(city().textContent).toBe("South City");
    show("riding", 7);
    expect(city().textContent).toBe("");
    expect(others()).toEqual(before);
    show("riding", 8);
    expect(text(".clock")).toBe("8:00 am");
  });

  it("takes no focus", () => {
    expect(container.querySelector("a, button, input, [tabindex]")).toBeNull();
  });
});
