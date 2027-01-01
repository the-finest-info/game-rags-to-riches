import {
  type SoundGroup,
  type SoundName,
  SOUNDS,
  type Sounds,
} from "../assets/sounds";
import type { Config } from "../config/config";
import type { GameState } from "../rules/game";
import { hasEnded } from "../rules/survival";
import type { SettingsStore, SoundSettings } from "../storage/sound-settings";
import { loopsOf, soundsBetween } from "./heard";
import { playClip, type Playing } from "./play-clip";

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
  let settings = store.load();
  const toggle = (what: "music" | "sound") => {
    const { isMusicOff, isSoundOff } = settings;
    settings =
      what === "music"
        ? { isMusicOff: !isMusicOff, isSoundOff }
        : { isMusicOff, isSoundOff: !isSoundOff };
    store.save(settings);
  };

  const effects = attempt(() => createEffects(sounds, config, createContext()));
  if (!effects) {
    const nothing = () => undefined;
    return {
      start: nothing,
      update: nothing,
      toggle,
      pause: nothing,
      resume: nothing,
      unlock: nothing,
      get settings() {
        return settings;
      },
    };
  }
  const music = attempt(createMusic);

  let isStarted = false;
  let isPaused = false;
  /** A game has begun and not ended. */
  let isRunning = false;

  const setLoudness = () => {
    const { isMusicOff, isSoundOff } = settings;
    effects.setOff(isSoundOff);
    attempt(() => {
      if (music) {
        music.volume = config.sound.musicPercent / 100;
        // Some devices do not let a page change the volume.
        music.muted = isMusicOff || isSoundOff;
      }
    });
  };
  const playMusic = () => attempt(() => music?.play());
  const pauseMusic = () => attempt(() => music?.pause());

  attempt(() => {
    if (music) {
      music.loop = true;
    }
  });
  setLoudness();

  return {
    start() {
      isStarted = true;
      isRunning = true;
      effects.resume();
      playMusic();
    },
    update(state) {
      const wasRunning = isRunning;
      isRunning = isStarted && !hasEnded(state, config);
      if (isRunning && !wasRunning) {
        playMusic();
      } else if (wasRunning && !isRunning) {
        pauseMusic();
        attempt(() => {
          if (music) {
            music.currentTime = 0;
          }
        });
      }
      effects.update(state);
    },
    toggle(what) {
      toggle(what);
      setLoudness();
    },
    pause() {
      isPaused = true;
      effects.suspend();
      pauseMusic();
    },
    resume() {
      isPaused = false;
      if (isStarted) {
        effects.resume();
      }
      if (isRunning) {
        playMusic();
      }
    },
    unlock() {
      if (!isStarted || isPaused) {
        return;
      }
      if (!effects.isHeard()) {
        effects.resume();
      }
      if (isRunning && music?.paused) {
        playMusic();
      }
    },
    get settings() {
      return settings;
    },
  };
}

/** Everything but the music. */
function createEffects(sounds: Sounds, config: Config, context: AudioContext) {
  const all = context.createGain();
  all.connect(context.destination);
  const createGroup = (percent: number) => {
    const group = context.createGain();
    group.gain.value = percent / 100;
    group.connect(all);
    return group;
  };
  const { characterPercent, surroundingsPercent, enemiesPercent } =
    config.sound;
  const groups: Readonly<Record<SoundGroup, GainNode>> = {
    character: createGroup(characterPercent),
    surroundings: createGroup(surroundingsPercent),
    enemies: createGroup(enemiesPercent),
  };
  const play = (name: SoundName, loudness: number): Playing => {
    const { group, isLoop } = SOUNDS[name];
    return playClip(context, groups[group], sounds, name, loudness, isLoop);
  };
  const isHeard = () => context.state === "running";

  const loops = new Map<SoundName, Playing>();
  let before: GameState | null = null;

  return {
    /** Whether the browser plays sound; there is none while it does not allow it or the game is paused. */
    isHeard,
    resume: () => attempt(() => context.resume()),
    suspend: () => attempt(() => context.suspend()),
    setOff: (isOff: boolean) =>
      attempt(() => {
        all.gain.value = isOff ? 0 : 1;
      }),
    update(state: GameState) {
      const singles = soundsBetween(before, state, config);
      const wanted = loopsOf(state, config);
      before = state;
      for (const [name, playing] of loops) {
        if (!wanted.has(name)) {
          playing.stop();
          loops.delete(name);
        }
      }
      // What is started while nothing is heard would come all at once later.
      if (!isHeard()) {
        return;
      }
      for (const [name, share] of wanted) {
        const playing = loops.get(name);
        if (playing) {
          playing.setLoudness(share);
        } else {
          loops.set(name, play(name, share));
        }
      }
      for (const name of singles) {
        play(name, 1);
      }
    },
  };
}

/** Calls the browser, which can refuse at once or later; then the result is undefined, and the game goes on. */
function attempt<T>(call: () => T): T | undefined {
  try {
    const result = call();
    if (result instanceof Promise) {
      result.catch(() => undefined);
    }
    return result;
  } catch {
    return undefined;
  }
}
