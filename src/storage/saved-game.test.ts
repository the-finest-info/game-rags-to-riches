import { describe, expect, it, vi } from "vitest";
import type { Config } from "../config/config";
import type { CharacterState } from "../rules/character";
import {
  type Actions,
  type GameState,
  type PlayerState,
  startGame,
  step,
  STEP_MS,
} from "../rules/game";
import { hasEnded, isWon } from "../rules/survival";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { createSavedGame, SAVE_KEY, SAVE_VERSION } from "./saved-game";

const none: Actions = { walk: null, presses: new Set() };
const right: Actions = { walk: "right", presses: new Set() };
const continueGame: Actions = {
  walk: null,
  presses: new Set(["continueGame"]),
};

const SLEEP = (config.sleep.durationSeconds * 1000) / STEP_MS;
const WORK = (config.work.durationSeconds * 1000) / STEP_MS;
const JAIL = (config.jail.durationSeconds * 1000) / STEP_MS;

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

function richState(
  overrides: {
    readonly day?: number;
    readonly hour?: number;
    readonly elapsedMs?: number;
    readonly activity?: CharacterState["activity"];
    readonly player?: Partial<PlayerState>;
  } = {},
): GameState {
  const start = startGame(config, seededRandom());
  return {
    ...start,
    time: {
      day: overrides.day ?? 3,
      hour: overrides.hour ?? 7,
      elapsedMs: overrides.elapsedMs ?? 250,
      playedMs: 123450,
    },
    character: {
      x: 1234.5,
      facing: "left",
      activity: overrides.activity ?? { kind: "standing" },
    },
    nextItemId: 42,
    enemies: [
      {
        kind: "robber",
        x: 1180.25,
        facing: "right",
        mode: "chasing",
        chasedMs: 3200,
        hasChased: true,
      },
      {
        kind: "police",
        x: 1320.5,
        facing: "left",
        mode: "leaving",
        chasedMs: 500,
        hasChased: true,
      },
    ],
    player: {
      ...start.player,
      moneyCents: 12345,
      bankCents: 67890,
      bottles: 3,
      tickets: 2,
      food: 72.5,
      rest: 64.25,
      alcohol: 15,
      bones: 4,
      haircutUntilDay: 6,
      roomUntilDay: { westRooms: 9, northLoft: 10 },
      jobsDone: { day: 3, jobs: ["sweepFloors", "carryCarpets"] },
      diplomaSteps: 5,
      degreeSteps: 2,
      learned: { onDay: { highSchool: 2, college: 3 }, collegeDays: 3 },
      career: {
        job: "clerk",
        daysWorked: { packer: 5, clerk: 2, manager: 0, director: 0 },
        closedOnDay: 3,
        missedDays: 1,
        salaryCents: 20000,
        blockedUntilDay: { packer: 0, clerk: 0, manager: 8, director: 0 },
      },
      ...overrides.player,
    },
    news: {
      items: [
        { kind: "paid", cents: 5000 },
        { kind: "missedDay", days: 1 },
      ],
      shownMs: 1200,
    },
  };
}

function play(
  state: GameState,
  actions: Actions,
  steps: number,
  using: Config = config,
  onStep?: (next: GameState) => void,
): GameState {
  const random = seededRandom();
  let current = state;
  for (let i = 0; i < steps; i++) {
    current = step(current, actions, using, random);
    onStep?.(current);
  }
  return current;
}

describe("createSavedGame round-trip and continuation", () => {
  it("writes under SAVE_KEY with SAVE_VERSION and reads back an equal state", () => {
    expect(SAVE_KEY).toBe("rags-to-riches.saved-game");
    expect(SAVE_VERSION).toBe(1);

    const storage = fakeStorage();
    const saver = createSavedGame(() => storage, config);
    const state = richState({ day: 3, hour: 7 });

    saver.update(state);

    const raw = storage.getItem(SAVE_KEY);
    expect(raw).not.toBeNull();
    // Pedestrians are not saved.
    const { pedestrians, ...saved } = state;
    expect(pedestrians).toEqual([]);
    expect(JSON.parse(raw!)).toEqual({ version: SAVE_VERSION, state: saved });

    const loader = createSavedGame(() => storage, config);
    expect(loader.load()).toEqual(state);
  });

  it("continues step by step identically to the original state with the same random numbers", () => {
    const storage = fakeStorage();
    const state = richState({ day: 2, hour: 7, elapsedMs: 0 });
    createSavedGame(() => storage, config).update(state);

    const loaded = createSavedGame(() => storage, config).load();
    expect(loaded).not.toBeNull();

    const randomOriginal = seededRandom(42);
    const randomLoaded = seededRandom(42);
    let original = state;
    let continued = loaded!;

    for (let i = 0; i < 200; i++) {
      const actions = i < 80 ? right : none;
      original = step(original, actions, config, randomOriginal);
      continued = step(continued, actions, config, randomLoaded);
    }
    expect(continued).toEqual(original);
  });
});

describe("when the game is saved", () => {
  it("does not save on day 1, saves once at 7 am on day 2, and saves again on day 3", () => {
    const storage = fakeStorage();
    const setItem = vi.spyOn(storage, "setItem");
    const savedGame = createSavedGame(() => storage, config);

    const day1Start = startGame(config, seededRandom());
    savedGame.update(day1Start);
    savedGame.update({
      ...day1Start,
      time: { ...day1Start.time, hour: 23, elapsedMs: 1000 },
      character: { ...day1Start.character, activity: { kind: "walking" } },
    });
    expect(setItem).not.toHaveBeenCalled();
    expect(storage.getItem(SAVE_KEY)).toBeNull();

    // Advance from Day 1, 6 am right across 7 am to Day 2.
    const beforeMorning: GameState = {
      ...day1Start,
      time: {
        day: 1,
        hour: 6,
        elapsedMs: config.time.nightHourSeconds * 1000 - STEP_MS,
        playedMs: 1000,
      },
    };
    const atMorning = play(beforeMorning, none, 1, config, (next) =>
      savedGame.update(next),
    );
    expect(atMorning.time).toMatchObject({ day: 2, hour: 7, elapsedMs: 0 });
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(createSavedGame(() => storage, config).load()).toEqual(atMorning);

    // Further steps on day 2 do not save a second time.
    play(atMorning, right, 50, config, (next) => savedGame.update(next));
    savedGame.update({
      ...atMorning,
      time: { ...atMorning.time, hour: 15, elapsedMs: 500 },
    });
    expect(setItem).toHaveBeenCalledTimes(1);

    // Next morning (day 3) replaces the saved game.
    const day3 = richState({ day: 3, hour: 7 });
    savedGame.update(day3);
    expect(setItem).toHaveBeenCalledTimes(2);
    expect(createSavedGame(() => storage, config).load()).toEqual(day3);
  });

  const timed = { elapsedMs: 0, durationMs: 1000 };
  it.each<readonly [CharacterState["activity"], boolean]>([
    [{ kind: "standing" }, true],
    [{ kind: "walking" }, true],
    [{ kind: "pickingUp", ...timed, itemId: 1 }, false],
    [{ kind: "entering", ...timed, place: "allNightStore" }, false],
    [
      {
        kind: "inside",
        ...timed,
        place: "allNightStore",
        traded: false,
        refusal: null,
      },
      false,
    ],
    [{ kind: "sleeping", ...timed, restPerHour: 5 }, false],
    [{ kind: "reading", place: "petrol" }, false],
    [{ kind: "banking", amount: 5, walk: null }, false],
    [{ kind: "working", ...timed, job: "washCars" }, false],
    [{ kind: "buying", ...timed }, false],
    [{ kind: "boarding", ...timed, to: "West City" }, false],
    [{ kind: "riding", ...timed, to: "West City" }, false],
    [{ kind: "jailed", ...timed }, false],
  ])("saves in %j only if standing or walking (%s)", (activity, shouldSave) => {
    const storage = fakeStorage();
    const savedGame = createSavedGame(() => storage, config);
    const day2 = richState({ day: 2, hour: 7, activity });

    savedGame.update(day2);
    expect(storage.getItem(SAVE_KEY) !== null).toBe(shouldSave);

    if (!shouldSave) {
      const standing: GameState = {
        ...day2,
        character: { ...day2.character, activity: { kind: "standing" } },
      };
      savedGame.update(standing);
      expect(createSavedGame(() => storage, config).load()).toEqual(standing);
    }
  });

  it("saves after sleep, work and jail pass 7 am", () => {
    // Sleep from Day 1, 10 pm until Day 2, 7 am.
    const sleepStorage = fakeStorage();
    const sleepSaver = createSavedGame(() => sleepStorage, config);
    const sleeping = richState({
      day: 1,
      hour: 22,
      elapsedMs: 0,
      activity: {
        kind: "sleeping",
        elapsedMs: 0,
        durationMs: config.sleep.durationSeconds * 1000,
        restPerHour: 5,
      },
    });
    const stillAsleep = play(sleeping, none, SLEEP - 1, config, (next) =>
      sleepSaver.update(next),
    );
    expect(sleepStorage.getItem(SAVE_KEY)).toBeNull();
    const awake = play(stillAsleep, none, 1, config, (next) =>
      sleepSaver.update(next),
    );
    expect(awake.time).toMatchObject({ day: 2, hour: 7 });
    expect(createSavedGame(() => sleepStorage, config).load()).toEqual(awake);

    // Work from Day 1, 6 am for 2 hours -> finishes Day 2, 8 am.
    const workStorage = fakeStorage();
    const workSaver = createSavedGame(() => workStorage, config);
    const working = richState({
      day: 1,
      hour: 6,
      elapsedMs: 0,
      activity: {
        kind: "working",
        job: "sweepFloors",
        elapsedMs: 0,
        durationMs: config.work.durationSeconds * 1000,
      },
    });
    const stillWorking = play(working, none, WORK - 1, config, (next) =>
      workSaver.update(next),
    );
    expect(workStorage.getItem(SAVE_KEY)).toBeNull();
    const afterWork = play(stillWorking, none, 1, config, (next) =>
      workSaver.update(next),
    );
    expect(afterWork.time).toMatchObject({ day: 2, hour: 8 });
    expect(createSavedGame(() => workStorage, config).load()).toEqual(
      afterWork,
    );

    // Jail from Day 1, 5 am for 4 hours -> leaves Day 2, 9 am.
    const jailStorage = fakeStorage();
    const jailSaver = createSavedGame(() => jailStorage, config);
    const jailed = richState({
      day: 1,
      hour: 5,
      elapsedMs: 0,
      activity: {
        kind: "jailed",
        elapsedMs: 0,
        durationMs: config.jail.durationSeconds * 1000,
      },
    });
    const stillJailed = play(jailed, none, JAIL - 1, config, (next) =>
      jailSaver.update(next),
    );
    expect(jailStorage.getItem(SAVE_KEY)).toBeNull();
    const released = play(stillJailed, none, 1, config, (next) =>
      jailSaver.update(next),
    );
    expect(released.time).toMatchObject({ day: 2, hour: 9 });
    expect(createSavedGame(() => jailStorage, config).load()).toEqual(released);
  });

  it("does not save again on the continued day, and saves on the next morning", () => {
    const storage = fakeStorage();
    const day5 = richState({ day: 5, hour: 7 });
    createSavedGame(() => storage, config).update(day5);

    const setItem = vi.spyOn(storage, "setItem");
    const continued = createSavedGame(() => storage, config);
    const loaded = continued.load();
    expect(loaded).toEqual(day5);

    continued.update(loaded!);
    continued.update({
      ...loaded!,
      time: { ...loaded!.time, hour: 14, elapsedMs: 500 },
    });
    expect(setItem).not.toHaveBeenCalled();

    const day6 = richState({ day: 6, hour: 7 });
    continued.update(day6);
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(createSavedGame(() => storage, config).load()).toEqual(day6);
  });

  it("keeps an older saved game on day 1 of a new game and replaces it on day 2", () => {
    const storage = fakeStorage();
    const day5 = richState({ day: 5, hour: 7 });
    createSavedGame(() => storage, config).update(day5);

    const savedGame = createSavedGame(() => storage, config);
    expect(savedGame.load()).toEqual(day5);

    // Player chooses a new game instead of continuing.
    const day1 = startGame(config, seededRandom());
    savedGame.update(day1);
    savedGame.update({
      ...day1,
      time: { ...day1.time, hour: 18, elapsedMs: 500 },
    });
    expect(createSavedGame(() => storage, config).load()).toEqual(day5);

    // On day 2 morning of the new game, the old save is replaced.
    const day2 = {
      ...day1,
      time: { day: 2, hour: 7, elapsedMs: 0, playedMs: 5000 },
    };
    savedGame.update(day2);
    expect(createSavedGame(() => storage, config).load()).toEqual(day2);
  });
});

describe("removing the saved game when the game ends", () => {
  it("removes the saved game once when lost, and again when a second game ends", () => {
    const storage = fakeStorage();
    const removeItem = vi.spyOn(storage, "removeItem");
    const savedGame = createSavedGame(() => storage, config);

    savedGame.update(richState({ day: 2, hour: 7 }));
    expect(storage.getItem(SAVE_KEY)).not.toBeNull();

    const lost = richState({
      day: 2,
      hour: 12,
      player: { food: 0, alcohol: 0 },
    });
    savedGame.update(lost);
    savedGame.update(lost);
    savedGame.update(lost);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    expect(removeItem).toHaveBeenCalledTimes(1);

    // Start a second game in the same session, save on day 2, then lose again.
    savedGame.update(startGame(config, seededRandom()));
    savedGame.update(richState({ day: 2, hour: 7 }));
    expect(storage.getItem(SAVE_KEY)).not.toBeNull();

    const lostAgain = richState({
      day: 2,
      hour: 16,
      player: { rest: 0, alcohol: 0 },
    });
    savedGame.update(lostAgain);
    savedGame.update(lostAgain);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    expect(removeItem).toHaveBeenCalledTimes(2);
  });

  it("removes the saved game once when won and does not write on a winning morning", () => {
    const storage = fakeStorage();
    const setItem = vi.spyOn(storage, "setItem");
    const removeItem = vi.spyOn(storage, "removeItem");
    const savedGame = createSavedGame(() => storage, config);

    savedGame.update(richState({ day: 2, hour: 7 }));
    expect(setItem).toHaveBeenCalledTimes(1);

    const wonOnMorning = richState({
      day: 3,
      hour: 7,
      player: { bankCents: config.goal.moneyCents },
    });
    savedGame.update(wonOnMorning);
    savedGame.update(wonOnMorning);
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(removeItem).toHaveBeenCalledTimes(1);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
  });
});

describe("invalid and incompatible saved games", () => {
  it.each<[string, string | null]>([
    ["nothing stored", null],
    ["damaged JSON", "{ version: 1"],
    ["JSON null", "null"],
    ["JSON array", "[]"],
    ["no state", JSON.stringify({ version: SAVE_VERSION })],
    ["null state", JSON.stringify({ version: SAVE_VERSION, state: null })],
    ["empty state", JSON.stringify({ version: SAVE_VERSION, state: {} })],
    [
      "newer version",
      JSON.stringify({ version: SAVE_VERSION + 1, state: richState() }),
    ],
    [
      "older version",
      JSON.stringify({ version: SAVE_VERSION - 1, state: richState() }),
    ],
    [
      "string version",
      JSON.stringify({ version: String(SAVE_VERSION), state: richState() }),
    ],
  ])("returns null for %s", (_, raw) => {
    const storage = fakeStorage(raw === null ? {} : { [SAVE_KEY]: raw });
    expect(createSavedGame(() => storage, config).load()).toBeNull();
  });

  it("returns null if a field is missing or of another type, or if activity is not standing/walking", () => {
    const valid = richState({ day: 2, hour: 7 });

    const missingTopLevel = { ...valid } as Record<string, unknown>;
    delete missingTopLevel.news;

    const missingNested = {
      ...valid,
      player: {
        ...valid.player,
        career: {
          ...valid.player.career,
          salaryCents: undefined,
        },
      },
    };

    const missingDeep = {
      ...valid,
      player: {
        ...valid.player,
        learned: {
          ...valid.player.learned,
          onDay: { highSchool: 0 },
        },
      },
    };

    const badStates: readonly unknown[] = [
      missingTopLevel,
      missingNested,
      missingDeep,
      { ...valid, time: { ...valid.time, day: "2" } },
      { ...valid, player: { ...valid.player, moneyCents: "200" } },
      { ...valid, items: {} },
      { ...valid, enemies: null },
      { ...valid, player: { ...valid.player, roomUntilDay: [] } },
      { ...valid, player: { ...valid.player, roomUntilDay: null } },
      { ...valid, character: { ...valid.character, facing: 1 } },
      { ...valid, news: { ...valid.news, shownMs: "0" } },
      {
        ...valid,
        character: {
          ...valid.character,
          activity: {
            kind: "inside",
            elapsedMs: 0,
            durationMs: 1000,
            place: "allNightStore",
            traded: false,
            refusal: null,
          },
        },
      },
      {
        ...valid,
        character: {
          ...valid.character,
          activity: { kind: "banking", amount: 5, walk: null },
        },
      },
    ];

    for (const state of badStates) {
      const storage = fakeStorage({
        [SAVE_KEY]: JSON.stringify({ version: SAVE_VERSION, state }),
      });
      expect(createSavedGame(() => storage, config).load()).toBeNull();
    }

    // Walking is accepted alongside standing.
    const walking = richState({
      day: 2,
      hour: 7,
      activity: { kind: "walking" },
    });
    const walkingStorage = fakeStorage({
      [SAVE_KEY]: JSON.stringify({ version: SAVE_VERSION, state: walking }),
    });
    expect(createSavedGame(() => walkingStorage, config).load()).toEqual(
      walking,
    );
  });
});

describe("changed configuration when continuing", () => {
  it("resets elapsedMs to 0 if a daytime hour was shortened to or below it", () => {
    const storage = fakeStorage();
    const saved = richState({ day: 2, hour: 10, elapsedMs: 5000 });
    createSavedGame(() => storage, config).update(saved);

    const shorter: Config = {
      ...config,
      time: { ...config.time, daytimeHourSeconds: 5 },
    };
    const loaded = createSavedGame(() => storage, shorter).load();
    expect(loaded?.time.elapsedMs).toBe(0);

    // Stepping after load does not corrupt player values.
    const after = step(loaded!, none, shorter, seededRandom());
    expect(after.player.food).toBeLessThanOrEqual(loaded!.player.food);
    expect(after.player.rest).toBeLessThanOrEqual(loaded!.player.rest);
    expect(after.player.alcohol).toBeLessThanOrEqual(loaded!.player.alcohol);

    // Still strictly below the new length: elapsedMs is kept.
    const slightlyLonger: Config = {
      ...config,
      time: { ...config.time, daytimeHourSeconds: 5.001 },
    };
    expect(
      createSavedGame(() => storage, slightlyLonger).load()?.time.elapsedMs,
    ).toBe(5000);
  });

  it("resets elapsedMs to 0 if a night hour was shortened to or below it", () => {
    const storage = fakeStorage();
    const saved = richState({ day: 2, hour: 22, elapsedMs: 2500 });
    createSavedGame(() => storage, config).update(saved);

    const shorter: Config = {
      ...config,
      time: { ...config.time, nightHourSeconds: 2 },
    };
    const loaded = createSavedGame(() => storage, shorter).load();
    expect(loaded?.time.elapsedMs).toBe(0);
  });

  it("accepts a saved game whose money now reaches a lowered goal and removes it on update", () => {
    const storage = fakeStorage();
    const saved = richState({
      day: 4,
      hour: 7,
      player: { moneyCents: 10000, bankCents: 40000 },
    });
    createSavedGame(() => storage, config).update(saved);

    const lowerGoal: Config = { ...config, goal: { moneyCents: 45000 } };
    const savedGame = createSavedGame(() => storage, lowerGoal);
    const loaded = savedGame.load();
    expect(loaded).toEqual(saved);
    expect(isWon(loaded!, lowerGoal)).toBe(true);
    expect(hasEnded(loaded!, lowerGoal)).toBe(true);

    savedGame.update(loaded!);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
  });
});

describe("storage errors", () => {
  it("handles an unreachable storage and tries only once per day or end", () => {
    const getStorage = vi.fn((): Storage => {
      throw new Error("storage blocked");
    });
    const savedGame = createSavedGame(getStorage, config);

    expect(savedGame.load()).toBeNull();
    expect(getStorage).toHaveBeenCalledTimes(1);

    const day2 = richState({ day: 2, hour: 7 });
    savedGame.update(day2);
    savedGame.update(day2);
    savedGame.update(day2);
    expect(getStorage).toHaveBeenCalledTimes(2);

    const day3 = richState({ day: 3, hour: 7 });
    savedGame.update(day3);
    savedGame.update(day3);
    expect(getStorage).toHaveBeenCalledTimes(3);

    const lost = richState({
      day: 3,
      hour: 10,
      player: { food: 0, alcohol: 0 },
    });
    savedGame.update(lost);
    savedGame.update(lost);
    expect(getStorage).toHaveBeenCalledTimes(4);
  });

  it("handles a full or refusing storage on getItem, setItem and removeItem without repeating", () => {
    const storage = fakeStorage();
    const getItem = vi.spyOn(storage, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    const setItem = vi.spyOn(storage, "setItem").mockImplementation(() => {
      throw new Error("quota exceeded");
    });
    const removeItem = vi
      .spyOn(storage, "removeItem")
      .mockImplementation(() => {
        throw new Error("denied");
      });

    const savedGame = createSavedGame(() => storage, config);
    expect(savedGame.load()).toBeNull();
    expect(getItem).toHaveBeenCalledTimes(1);

    const day2 = richState({ day: 2, hour: 7 });
    savedGame.update(day2);
    savedGame.update(day2);
    expect(setItem).toHaveBeenCalledTimes(1);

    const lost = richState({
      day: 2,
      hour: 9,
      player: { food: 0, alcohol: 0 },
    });
    savedGame.update(lost);
    savedGame.update(lost);
    expect(removeItem).toHaveBeenCalledTimes(1);
  });
});

describe("continueGame in step", () => {
  it("has no effect during a running game or after the game has ended", () => {
    const running = startGame(config, seededRandom());
    expect(step(running, continueGame, config, seededRandom(7))).toEqual(
      step(running, none, config, seededRandom(7)),
    );

    const lost = richState({ player: { food: 0, alcohol: 0 } });
    expect(step(lost, continueGame, config, seededRandom(7))).toBe(lost);

    const won = richState({ player: { bankCents: config.goal.moneyCents } });
    expect(step(won, continueGame, config, seededRandom(7))).toBe(won);
  });
});
