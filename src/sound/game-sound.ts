import type { Sounds } from "../assets/sounds";
import type { Config } from "../config/config";
import type { GameState } from "../rules/game";
import type { SettingsStore, SoundSettings } from "../storage/sound-settings";

/** Music and sound effects of the running game (TS-13.3). No function ever throws. */
export interface GameSound {
  /** Once, when the first game begins. */
  start(): void;
  /** After every step. */
  update(state: GameState): void;
  toggle(what: "music" | "sound"): void;
  pause(): void;
  resume(): void;
  /** At every press of a key. */
  unlock(): void;
  readonly settings: SoundSettings;
}

export function createGameSound(
  sounds: Sounds,
  config: Config,
  store: SettingsStore,
  createContext: () => AudioContext,
  createMusic: () => HTMLAudioElement,
): GameSound {
  void [sounds, config, store, createContext, createMusic];
  throw new Error("not yet written");
}
