import { describe, expect, it } from "vitest";
import type { Inside } from "../rules/character";
import { cities } from "../rules/cities";
import { type Actions, startGame, step, STEP_MS } from "../rules/game";
import { loopsOf, soundsBetween } from "../sound/heard";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { createSavedGame, SAVE_KEY, SAVE_VERSION } from "./saved-game";

function fakeStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
    clear: () => {
      data.clear();
    },
  };
}

describe("saved games from before US-12.2 and US-12.3", () => {
  it("continues an older saved game and sets refusal on its first visit", () => {
    const base = startGame(config, seededRandom());
    const nightStore = cities[0].buildings.find(
      ({ id }) => id === "nightStore",
    )!;
    const doorX = nightStore.x + nightStore.doorway!.x + 12;

    // A saved game written before Inside.refusal existed (saved on the street, no pedestrians).
    const oldState = {
      time: base.time,
      character: { x: doorX, facing: "right", activity: { kind: "standing" } },
      items: [],
      nextItemId: 1,
      enemies: [],
      player: { ...base.player, moneyCents: 0, bottles: 0 },
      news: base.news,
    };
    const storage = fakeStorage({
      [SAVE_KEY]: JSON.stringify({ version: SAVE_VERSION, state: oldState }),
    });

    const saved = createSavedGame(() => storage, config);
    const loaded = saved.load();
    expect(loaded).not.toBeNull();

    const random = seededRandom();
    const enter: Actions = { walk: null, presses: new Set(["enter"]) };
    const none: Actions = { walk: null, presses: new Set() };
    let state = step(loaded!, enter, config, random);
    const steps = Math.ceil(
      (config.doorway.enterDurationSeconds * 1000) / STEP_MS,
    );
    for (let i = 0; i < steps; i++) {
      state = step(state, none, config, random);
    }

    expect(state.character.activity.kind).toBe("inside");
    expect((state.character.activity as Inside).refusal).toBe("noMoney");
  });

  it("continues a saved game whose enemies have no hasChased field", () => {
    const base = startGame(config, seededRandom());
    const oldState = {
      time: base.time,
      character: { x: 1000, facing: "right", activity: { kind: "standing" } },
      items: [],
      nextItemId: 1,
      enemies: [
        {
          kind: "robber",
          x: 960,
          facing: "right",
          mode: "chasing",
          chasedMs: 500,
        },
      ],
      player: { ...base.player, moneyCents: 200, haircutUntilDay: 5 },
      news: base.news,
    };
    const storage = fakeStorage({
      [SAVE_KEY]: JSON.stringify({ version: SAVE_VERSION, state: oldState }),
    });

    const saved = createSavedGame(() => storage, config);
    const loaded = saved.load();
    expect(loaded).not.toBeNull();
    expect(loopsOf(loaded!, config).get("robber-chase")).toBe(1);

    const random = seededRandom();
    const none: Actions = { walk: null, presses: new Set() };
    let state = loaded!;
    for (let i = 0; i < 2_000 && state.enemies.length > 0; i++) {
      const next = step(state, none, config, random);
      loopsOf(next, config);
      soundsBetween(state, next, config);
      state = next;
    }
    expect(state.enemies).toEqual([]);
  });
});
