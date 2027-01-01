import type { Config } from "../config/config";
import { type GameState, startGame } from "../rules/game";
import { hasEnded } from "../rules/survival";
import { hourMs } from "../rules/time";

export const SAVE_KEY = "rags-to-riches.saved-game";

/**
 * The key for a game at this path. All versions at one address share the storage of the browser, so each
 * folder has its own key; at the top of an address it is the one of the first version.
 */
export function saveKeyOf(path: string): string {
  return keyIn(path, SAVE_KEY);
}

/** A key of the storage with the folder of a path behind it. */
export function keyIn(path: string, key: string): string {
  const folder = path.slice(0, path.lastIndexOf("/") + 1);
  return folder === "" || folder === "/" ? key : `${key}:${folder}`;
}

/** Raise it when a state saved before does not fit the rules or the map any more. */
export const SAVE_VERSION = 1;

/** Pedestrians are not worth saving; new ones come soon. */
type SavedState = Omit<GameState, "pedestrians">;

function withoutPedestrians(state: GameState): SavedState {
  const { pedestrians, ...saved } = state;
  void pedestrians;
  return saved;
}

export interface SavedGame {
  /** Null if there is none that can be continued. */
  load(): GameState | null;
  /** Saves or removes the game if it is time to; called after every step. */
  update(state: GameState): void;
}

function isOnStreet({ character }: SavedState): boolean {
  const { kind } = character.activity;
  return kind === "standing" || kind === "walking";
}

/** Whether a value has all fields of the sample with the same types; null in the sample fits all. */
function fits(value: unknown, sample: unknown): boolean {
  if (sample === null) {
    return true;
  }
  if (Array.isArray(sample) || Array.isArray(value)) {
    return Array.isArray(sample) && Array.isArray(value);
  }
  if (typeof sample !== "object") {
    return typeof value === typeof sample;
  }
  return (
    typeof value === "object" &&
    value !== null &&
    Object.entries(sample).every(([key, part]) =>
      fits((value as Record<string, unknown>)[key], part),
    )
  );
}

/** Keeps the game in the storage of the browser, which can refuse every access. */
export function createSavedGame(
  storage: () => Storage,
  config: Config,
  key = SAVE_KEY,
): SavedGame {
  let savedDay = 1;
  let wasEnded = false;

  /** The game goes on without a saved game if the storage fails. */
  const attempt = <T>(access: (store: Storage) => T): T | null => {
    try {
      return access(storage());
    } catch {
      return null;
    }
  };

  const read = (text: string): GameState | null => {
    const sample = {
      version: SAVE_VERSION,
      state: withoutPedestrians(startGame(config, Math.random)),
    };
    const saved: unknown = JSON.parse(text);
    if (!fits(saved, sample)) {
      return null;
    }
    const { version, state } = saved as typeof sample;
    return version === SAVE_VERSION && isOnStreet(state)
      ? { ...state, pedestrians: [] }
      : null;
  };

  /** The hours can have become shorter since the game was saved. */
  const adapt = (state: GameState): GameState => {
    const { time } = state;
    return time.elapsedMs < hourMs(time.hour, config)
      ? state
      : { ...state, time: { ...time, elapsedMs: 0 } };
  };

  return {
    load() {
      const state = attempt((store) => {
        const text = store.getItem(key);
        return text === null ? null : read(text);
      });
      if (!state) {
        return null;
      }
      savedDay = state.time.day;
      return adapt(state);
    },
    update(state) {
      const isEnded = hasEnded(state, config);
      if (isEnded && !wasEnded) {
        attempt((store) => store.removeItem(key));
      }
      wasEnded = isEnded;
      const { day } = state.time;
      // An earlier day belongs to a new game.
      savedDay = Math.min(savedDay, day);
      if (isEnded || day === savedDay || !isOnStreet(state)) {
        return;
      }
      savedDay = day;
      const text = JSON.stringify({
        version: SAVE_VERSION,
        state: withoutPedestrians(state),
      });
      attempt((store) => store.setItem(key, text));
    },
  };
}
