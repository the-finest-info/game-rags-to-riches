import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { type GameState, startGame } from "../rules/game";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { createSavedGame, SAVE_KEY, saveKeyOf } from "./saved-game";

function fakeStorage(): Storage {
  const data = new Map<string, string>();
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

const gameConfig: Config = {
  ...config,
  goal: { ...config.goal, moneyCents: 10_000 },
  start: {
    ...config.start,
    moneyCents: 100,
    bankCents: 0,
    food: 100,
    rest: 100,
    alcohol: 0,
  },
};

const richConfig: Config = {
  ...gameConfig,
  start: { ...gameConfig.start, moneyCents: 20_000 },
};

function morningState(day: number, cfg: Config = gameConfig): GameState {
  const start = startGame(cfg, seededRandom());
  return {
    ...start,
    time: { day, hour: 7, elapsedMs: 0, playedMs: 12_000 },
    character: { x: 800, facing: "right", activity: { kind: "standing" } },
  };
}

describe("saveKeyOf", () => {
  it("returns SAVE_KEY for root and for paths without a slash", () => {
    expect(saveKeyOf("/")).toBe(SAVE_KEY);
    expect(saveKeyOf("/index.html")).toBe(SAVE_KEY);
    expect(saveKeyOf("")).toBe(SAVE_KEY);
    expect(saveKeyOf("index.html")).toBe(SAVE_KEY);
  });

  it("appends the folder for any other path and matches index.html to its folder", () => {
    expect(saveKeyOf("/latest/")).toBe(`${SAVE_KEY}:/latest/`);
    expect(saveKeyOf("/latest/index.html")).toBe(`${SAVE_KEY}:/latest/`);
    expect(saveKeyOf("/game-rags-to-riches/v1.0.0/")).toBe(
      `${SAVE_KEY}:/game-rags-to-riches/v1.0.0/`,
    );
    expect(saveKeyOf("/game-rags-to-riches/v1.0.0/index.html")).toBe(
      `${SAVE_KEY}:/game-rags-to-riches/v1.0.0/`,
    );
    expect(saveKeyOf("/a/")).not.toBe(saveKeyOf("/b/"));
  });
});

describe("createSavedGame with separate keys", () => {
  it("uses SAVE_KEY when no key is given and stays separate from a folder key", () => {
    const storage = fakeStorage();
    const folderKey = saveKeyOf("/v1.0.0/");
    const rootState = morningState(2);

    createSavedGame(() => storage, gameConfig).update(rootState);

    expect(storage.getItem(SAVE_KEY)).not.toBeNull();
    expect(storage.getItem(folderKey)).toBeNull();
    expect(createSavedGame(() => storage, gameConfig).load()).toEqual({
      ...rootState,
      pedestrians: [],
    });
    expect(
      createSavedGame(() => storage, gameConfig, folderKey).load(),
    ).toBeNull();
  });

  it("keeps saved games of two keys apart when saving and loading on one storage", () => {
    const storage = fakeStorage();
    const keyA = saveKeyOf("/v1.0.0/");
    const keyB = saveKeyOf("/latest/");
    const stateA = morningState(2);
    const stateB = morningState(4);

    createSavedGame(() => storage, gameConfig, keyA).update(stateA);
    expect(createSavedGame(() => storage, gameConfig, keyB).load()).toBeNull();

    createSavedGame(() => storage, gameConfig, keyB).update(stateB);
    expect(createSavedGame(() => storage, gameConfig, keyA).load()).toEqual({
      ...stateA,
      pedestrians: [],
    });
    expect(createSavedGame(() => storage, gameConfig, keyB).load()).toEqual({
      ...stateB,
      pedestrians: [],
    });
  });

  it("removes only its own key when a game ends", () => {
    const storage = fakeStorage();
    const keyA = saveKeyOf("/v1.0.0/");
    const keyB = saveKeyOf("/latest/");
    const gameA = createSavedGame(() => storage, gameConfig, keyA);
    const gameB = createSavedGame(() => storage, gameConfig, keyB);
    const stateA = morningState(2);
    const stateB = morningState(3);

    gameA.update(stateA);
    gameB.update(stateB);
    gameA.update(morningState(3, richConfig));

    expect(storage.getItem(keyA)).toBeNull();
    expect(createSavedGame(() => storage, gameConfig, keyA).load()).toBeNull();
    expect(createSavedGame(() => storage, gameConfig, keyB).load()).toEqual({
      ...stateB,
      pedestrians: [],
    });
  });
});
