export interface SoundSettings {
  readonly isMusicOff: boolean;
  readonly isSoundOff: boolean;
}

export interface SettingsStore {
  load(): SoundSettings;
  save(settings: SoundSettings): void;
}

export const SOUND_KEY = "rags-to-riches.sound";

/** The key for a game at this path, with the folder behind it as saveKeyOf does. */
export function soundKeyOf(path: string): string {
  void path;
  throw new Error("not yet written");
}

/** Keeps what is turned off in the storage of the browser, which can refuse every access; then everything is on. */
export function createSettingsStore(
  storage: () => Storage,
  key = SOUND_KEY,
): SettingsStore {
  void [storage, key];
  throw new Error("not yet written");
}
