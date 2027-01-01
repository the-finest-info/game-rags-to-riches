import { describe, expect, it } from "vitest";
import { createSettingsStore, SOUND_KEY, soundKeyOf } from "./sound-settings";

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

describe("soundKeyOf", () => {
  it("uses SOUND_KEY at the root and appends the folder otherwise", () => {
    expect(soundKeyOf("")).toBe(SOUND_KEY);
    expect(soundKeyOf("/")).toBe(SOUND_KEY);
    expect(soundKeyOf("/index.html")).toBe(SOUND_KEY);
    expect(soundKeyOf("/game-rags-to-riches/v1.1.0/")).toBe(
      `${SOUND_KEY}:/game-rags-to-riches/v1.1.0/`,
    );
    expect(soundKeyOf("/game-rags-to-riches/main/index.html")).toBe(
      `${SOUND_KEY}:/game-rags-to-riches/main/`,
    );
  });
});

describe("createSettingsStore", () => {
  const allOn = { isMusicOff: false, isSoundOff: false };

  it("defaults to everything on when nothing is stored, and saves and loads settings", () => {
    const storage = fakeStorage();
    const store = createSettingsStore(() => storage);
    expect(store.load()).toEqual(allOn);

    store.save({ isMusicOff: true, isSoundOff: false });
    expect(store.load()).toEqual({ isMusicOff: true, isSoundOff: false });

    store.save({ isMusicOff: true, isSoundOff: true });
    expect(store.load()).toEqual({ isMusicOff: true, isSoundOff: true });
  });

  it("keeps two folders apart using soundKeyOf", () => {
    const storage = fakeStorage();
    const first = createSettingsStore(() => storage, soundKeyOf("/a/"));
    const second = createSettingsStore(() => storage, soundKeyOf("/b/"));

    first.save({ isMusicOff: true, isSoundOff: false });
    expect(first.load()).toEqual({ isMusicOff: true, isSoundOff: false });
    expect(second.load()).toEqual(allOn);
  });

  it.each([
    "not json",
    "null",
    "[]",
    "{}",
    JSON.stringify({ isMusicOff: "yes", isSoundOff: false }),
    JSON.stringify({ isMusicOff: true }),
  ])("returns all on for damaged data: %s", (raw) => {
    const storage = fakeStorage({ [SOUND_KEY]: raw });
    const store = createSettingsStore(() => storage);
    expect(store.load()).toEqual(allOn);
  });

  it("never throws and returns all on when storage refuses access", () => {
    const throwing = createSettingsStore(() => {
      throw new Error("denied");
    });
    expect(throwing.load()).toEqual(allOn);
    expect(() =>
      throwing.save({ isMusicOff: true, isSoundOff: true }),
    ).not.toThrow();

    const brokenStorage: Storage = {
      ...fakeStorage(),
      getItem: () => {
        throw new Error("no read");
      },
      setItem: () => {
        throw new Error("no write");
      },
    };
    const store = createSettingsStore(() => brokenStorage);
    expect(store.load()).toEqual(allOn);
    expect(() =>
      store.save({ isMusicOff: true, isSoundOff: false }),
    ).not.toThrow();
  });
});
