import { keyIn } from "./saved-game";

export interface SoundSettings {
  readonly isMusicOff: boolean;
  readonly isSoundOff: boolean;
}

export interface SettingsStore {
  load(): SoundSettings;
  save(settings: SoundSettings): void;
}

export const SOUND_KEY = "rags-to-riches.sound";

const ALL_ON: SoundSettings = { isMusicOff: false, isSoundOff: false };

/** The key for a game at this path, with the folder behind it as saveKeyOf does. */
export function soundKeyOf(path: string): string {
  return keyIn(path, SOUND_KEY);
}

/** Keeps what is turned off in the storage of the browser, which can refuse every access; then everything is on. */
export function createSettingsStore(
  storage: () => Storage,
  key = SOUND_KEY,
): SettingsStore {
  return {
    load() {
      try {
        const saved: unknown = JSON.parse(storage().getItem(key) ?? "null");
        return areSettings(saved)
          ? { isMusicOff: saved.isMusicOff, isSoundOff: saved.isSoundOff }
          : ALL_ON;
      } catch {
        return ALL_ON;
      }
    },
    save(settings) {
      try {
        storage().setItem(key, JSON.stringify(settings));
      } catch {
        // They hold until the page is loaded again.
      }
    },
  };
}

function areSettings(value: unknown): value is SoundSettings {
  const { isMusicOff, isSoundOff } = (value ?? {}) as Partial<SoundSettings>;
  return typeof isMusicOff === "boolean" && typeof isSoundOff === "boolean";
}
