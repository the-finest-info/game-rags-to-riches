import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { type GameState, startGame, step } from "../rules/game";
import type { Pedestrian } from "../rules/pedestrians";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { createSavedGame, SAVE_KEY, SAVE_VERSION } from "./saved-game";

function fakeStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    key(index) {
      return [...data.keys()][index] ?? null;
    },
    getItem(key) {
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      data.set(key, value);
    },
    removeItem(key) {
      data.delete(key);
    },
    clear() {
      data.clear();
    },
  };
}

const samplePedestrians: readonly Pedestrian[] = [
  {
    x: 840,
    facing: "left",
    speedPixelsPerSecond: 60,
    depth: -6,
    tallerPixels: 2,
    look: {
      appearance: "casual",
      city: "South City",
      sex: "woman",
      outfit: 0,
      hairStyle: 0,
      beardStyle: 0,
      hatStyle: 0,
      isBearded: false,
      hasHelmet: false,
      skin: 0.4,
      hair: 0.2,
      top: 0.7,
      bottom: 0.1,
    },
  },
  {
    x: 760,
    facing: "right",
    speedPixelsPerSecond: 35,
    depth: 3,
    tallerPixels: -3,
    look: {
      appearance: "blueCollar",
      city: "South City",
      sex: "man",
      outfit: 0,
      hairStyle: 0,
      beardStyle: 0,
      hatStyle: 0,
      isBearded: true,
      hasHelmet: true,
      skin: 0.8,
      hair: 0.5,
      top: 0.3,
      bottom: 0.6,
    },
  },
];

function morningWithPedestrians(day = 2): GameState {
  const start = startGame(config, seededRandom());
  return {
    ...start,
    time: { day, hour: 7, elapsedMs: 0, playedMs: 12000 },
    character: { x: 800, facing: "right", activity: { kind: "standing" } },
    pedestrians: samplePedestrians,
  };
}

describe("saved games and pedestrians", () => {
  it("keeps SAVE_VERSION unchanged, writes without pedestrians and loads with an empty list", () => {
    expect(SAVE_VERSION).toBe(1);

    const storage = fakeStorage();
    const state = morningWithPedestrians(3);
    createSavedGame(() => storage, config).update(state);

    const raw = storage.getItem(SAVE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!) as {
      version: number;
      state: Record<string, unknown>;
    };
    expect(parsed.version).toBe(SAVE_VERSION);
    expect("pedestrians" in parsed.state).toBe(false);

    const loaded = createSavedGame(() => storage, config).load();
    expect(loaded).toEqual({ ...state, pedestrians: [] });
  });

  it("loads a saved game from before pedestrians existed and lets new ones appear", () => {
    const state = morningWithPedestrians(4);
    const { pedestrians: _, ...withoutPedestrians } = state;
    void _;
    const oldSave = JSON.stringify({
      version: SAVE_VERSION,
      state: withoutPedestrians,
    });
    const storage = fakeStorage({ [SAVE_KEY]: oldSave });

    const loaded = createSavedGame(() => storage, config).load();
    expect(loaded).toEqual({ ...state, pedestrians: [] });

    const busy: Config = {
      ...config,
      pedestrians: { ...config.pedestrians, arrivalSeconds: 0.001 },
      southPedestrians: {
        ...config.southPedestrians,
        perHour: Array.from({ length: 24 }, () => 4),
      },
    };
    const next = step(
      loaded!,
      { walk: null, presses: new Set() },
      busy,
      seededRandom(),
    );
    expect(next.pedestrians).toHaveLength(1);
  });

  it("replaces any stray pedestrians field in stored JSON with an empty list", () => {
    const state = morningWithPedestrians(5);
    const { pedestrians: _, ...base } = state;
    void _;

    for (const stray of [samplePedestrians, "unexpected", 123, null]) {
      const storage = fakeStorage({
        [SAVE_KEY]: JSON.stringify({
          version: SAVE_VERSION,
          state: { ...base, pedestrians: stray },
        }),
      });
      const loaded = createSavedGame(() => storage, config).load();
      expect(loaded).toEqual({ ...state, pedestrians: [] });
    }
  });
});
