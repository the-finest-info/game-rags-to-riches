import { describe, expect, it, vi } from "vitest";
import type { Config } from "../config/config";
import { type GameState, startGame } from "../rules/game";
import type { SettingsStore, SoundSettings } from "../storage/sound-settings";
import { fakeAudio, fakeMusic, testSounds } from "../testing/audio";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { createGameSound } from "./game-sound";
import { LOOP_FADE_MS } from "./play-clip";

function makeStore(
  initial: SoundSettings = { isMusicOff: false, isSoundOff: false },
) {
  let saved = initial;
  const save = vi.fn((next: SoundSettings) => {
    saved = next;
  });
  const store: SettingsStore = {
    load: () => saved,
    save,
  };
  return { store, save, current: () => saved };
}

function setup(
  options: {
    readonly config?: Config;
    readonly initial?: SoundSettings;
  } = {},
) {
  const sounds = testSounds();
  const audio = fakeAudio(sounds);
  const music = fakeMusic();
  const store = makeStore(options.initial);
  const config = options.config ?? testConfig;
  const sound = createGameSound(
    sounds,
    config,
    store.store,
    () => audio.context,
    () => music.element,
  );
  return { sound, audio, music, store, config };
}

function walkingState(state: GameState): GameState {
  return {
    ...state,
    character: { ...state.character, activity: { kind: "walking" } },
  };
}

function lostState(state: GameState): GameState {
  return { ...state, player: { ...state.player, food: 0, alcohol: 0 } };
}

function wonState(state: GameState): GameState {
  return {
    ...state,
    player: { ...state.player, moneyCents: testConfig.goal.moneyCents },
  };
}

describe("createGameSound", () => {
  it("stays silent before start, then plays music in a loop and steps while walking", () => {
    const { sound, audio, music, config } = setup();
    const state = startGame(config, seededRandom());

    expect(music.isPlaying()).toBe(false);
    expect(audio.heard()).toEqual([]);

    // Resume and unlock before start do not start music or effects.
    sound.resume();
    sound.unlock();
    expect(music.isPlaying()).toBe(false);
    expect(audio.context.state).toBe("suspended");

    sound.start();
    expect(music.isPlaying()).toBe(true);
    expect(music.isLoop()).toBe(true);
    expect(music.loudness()).toBeCloseTo(config.sound.musicPercent / 100, 5);

    sound.update(state);
    audio.advance(LOOP_FADE_MS);
    expect(audio.heard()).toEqual([]);

    sound.update(walkingState(state));
    audio.advance(LOOP_FADE_MS);
    expect(audio.heard()).toEqual([
      {
        name: "steps",
        isLoop: true,
        loudness: config.sound.characterPercent / 100,
      },
    ]);

    sound.update(state);
    audio.advance(LOOP_FADE_MS);
    expect(audio.heard()).toEqual([]);
  });

  it("handles toggles alone and together, keeps playing silently, and saves settings", () => {
    const { sound, audio, music, store, config } = setup();
    const state = walkingState(startGame(config, seededRandom()));
    sound.start();
    sound.update(state);
    audio.advance(LOOP_FADE_MS);

    const musicVol = config.sound.musicPercent / 100;
    const charVol = config.sound.characterPercent / 100;

    // Toggle music off: music silent, effects still audible.
    sound.toggle("music");
    expect(sound.settings).toEqual({ isMusicOff: true, isSoundOff: false });
    expect(store.current()).toEqual({ isMusicOff: true, isSoundOff: false });
    expect(music.isPlaying()).toBe(true);
    expect(music.loudness()).toBe(0);
    expect(audio.heard()[0].loudness).toBeCloseTo(charVol, 5);

    // Toggle sound off as well: everything silent.
    sound.toggle("sound");
    expect(sound.settings).toEqual({ isMusicOff: true, isSoundOff: true });
    expect(store.current()).toEqual({ isMusicOff: true, isSoundOff: true });
    expect(music.loudness()).toBe(0);
    expect(audio.heard()[0].loudness).toBe(0);

    // Toggle sound back on: effects return, music stays off.
    sound.toggle("sound");
    expect(sound.settings).toEqual({ isMusicOff: true, isSoundOff: false });
    expect(music.loudness()).toBe(0);
    expect(audio.heard()[0].loudness).toBeCloseTo(charVol, 5);

    // Toggle music back on: music returns.
    sound.toggle("music");
    expect(sound.settings).toEqual({ isMusicOff: false, isSoundOff: false });
    expect(music.loudness()).toBeCloseTo(musicVol, 5);
  });

  it("silences the music as well when only all sound is off", () => {
    const { sound, music, config } = setup();
    sound.start();
    sound.toggle("sound");
    expect(music.isPlaying()).toBe(true);
    expect(music.loudness()).toBe(0);
    sound.toggle("sound");
    expect(music.loudness()).toBeCloseTo(config.sound.musicPercent / 100, 5);
  });

  it("loads initial settings from the store", () => {
    const { sound, music } = setup({
      initial: { isMusicOff: true, isSoundOff: false },
    });
    expect(sound.settings).toEqual({ isMusicOff: true, isSoundOff: false });
    sound.start();
    expect(music.isPlaying()).toBe(true);
    expect(music.loudness()).toBe(0);
  });

  it("stops loops, rewinds music on end, plays game-over or fanfare, and restarts music on new game", () => {
    const { sound, audio, music, config } = setup();
    const state = walkingState(startGame(config, seededRandom()));
    sound.start();
    sound.update(state);
    audio.advance(LOOP_FADE_MS);
    music.setPosition(12.5);

    sound.update(lostState(state));
    audio.advance(LOOP_FADE_MS);
    expect(music.isPlaying()).toBe(false);
    expect(music.position()).toBe(0);
    expect(audio.heard()).toEqual([
      {
        name: "game-over",
        isLoop: false,
        loudness: config.sound.characterPercent / 100,
      },
    ]);

    // New game restarts music.
    const fresh = startGame(config, seededRandom());
    sound.update(fresh);
    expect(music.isPlaying()).toBe(true);
    // The sound of the end plays to its own end.
    audio.advance(1_000);
    expect(audio.heard()).toEqual([]);

    // Winning plays fanfare and stops music.
    music.setPosition(8);
    sound.update(wonState(fresh));
    expect(music.isPlaying()).toBe(false);
    expect(music.position()).toBe(0);
    expect(audio.heard()).toEqual([
      {
        name: "fanfare",
        isLoop: false,
        loudness: config.sound.characterPercent / 100,
      },
    ]);
  });

  it("pauses and resumes audio and music appropriately in each state", () => {
    const { sound, audio, music, config } = setup();
    const state = walkingState(startGame(config, seededRandom()));

    // Before start: pause/resume leave music off.
    sound.pause();
    sound.resume();
    expect(music.isPlaying()).toBe(false);

    // During a running game: pause halts, resume continues without rewinding music.
    sound.start();
    sound.update(state);
    audio.advance(LOOP_FADE_MS);
    music.setPosition(7);

    sound.pause();
    expect(music.isPlaying()).toBe(false);
    expect(audio.heard()).toEqual([]);
    // Unlock while paused does not resume.
    sound.unlock();
    expect(music.isPlaying()).toBe(false);
    expect(audio.heard()).toEqual([]);

    sound.resume();
    expect(music.isPlaying()).toBe(true);
    expect(music.position()).toBe(7);
    expect(audio.heard()).toHaveLength(1);

    // After the end: resume does not restart music.
    sound.update(lostState(state));
    sound.pause();
    sound.resume();
    expect(music.isPlaying()).toBe(false);
  });

  it("does not queue sounds while blocked and starts active loops on unlock", () => {
    const { sound, audio, music, config } = setup();
    const state = startGame(config, seededRandom());
    audio.setBlocked(true);
    music.setBlocked(true);

    sound.start();
    expect(music.isPlaying()).toBe(false);

    // Update while blocked starts nothing.
    sound.update(walkingState(state));
    expect(audio.heard()).toEqual([]);

    // Unblock and unlock: music and the still-active loop start.
    audio.setBlocked(false);
    music.setBlocked(false);
    sound.unlock();
    expect(music.isPlaying()).toBe(true);
    sound.update(walkingState(state));
    audio.advance(LOOP_FADE_MS);
    expect(music.isPlaying()).toBe(true);
    expect(audio.heard()).toHaveLength(1);
    expect(audio.heard()[0].name).toBe("steps");

    // Unlock while already playing does not reset music position.
    music.setPosition(5);
    sound.unlock();
    expect(music.position()).toBe(5);

    // After end, unlock does not restart music.
    sound.update(lostState(state));
    sound.unlock();
    expect(music.isPlaying()).toBe(false);
  });

  it("keeps running when music fails, when Web Audio API is unavailable, or when browser throws", () => {
    // Music fails, effects still work.
    const { sound, audio, music, config } = setup();
    music.setBlocked(true);
    const state = startGame(config, seededRandom());
    expect(() => sound.start()).not.toThrow();
    sound.update(walkingState(state));
    audio.advance(LOOP_FADE_MS);
    expect(audio.heard()).toHaveLength(1);

    // Browser throws on createBuffer / start, then recovers.
    audio.setFailing("create", true);
    expect(() => sound.update(lostState(state))).not.toThrow();
    audio.setFailing("create", false);
    const fresh = startGame(config, seededRandom());
    sound.update(fresh);
    sound.update(walkingState(fresh));
    audio.advance(LOOP_FADE_MS);
    expect(audio.heard()[0].name).toBe("steps");

    // No Web Audio API at all: keeps settings and never throws.
    const store = makeStore();
    const noAudio = createGameSound(
      testSounds(),
      config,
      store.store,
      () => {
        throw new Error("no AudioContext");
      },
      () => fakeMusic().element,
    );
    expect(() => noAudio.start()).not.toThrow();
    expect(() => noAudio.update(state)).not.toThrow();
    expect(() => noAudio.pause()).not.toThrow();
    expect(() => noAudio.resume()).not.toThrow();
    expect(() => noAudio.unlock()).not.toThrow();
    noAudio.toggle("music");
    expect(noAudio.settings).toEqual({ isMusicOff: true, isSoundOff: false });
    expect(store.current()).toEqual({ isMusicOff: true, isSoundOff: false });
  });

  it("goes on with a loop over many steps instead of starting it again", () => {
    const { sound, audio, config } = setup();
    const state = walkingState(startGame(config, seededRandom()));
    sound.start();
    for (let i = 0; i < 50; i++) {
      sound.update(state);
      audio.advance(10);
    }
    expect(audio.heard()).toEqual([
      {
        name: "steps",
        isLoop: true,
        loudness: config.sound.characterPercent / 100,
      },
    ]);
  });

  it("plays no single sound later that came while sound was blocked", () => {
    const { sound, audio, config } = setup();
    const state = startGame(config, seededRandom());
    sound.start();
    sound.update(state);
    audio.setBlocked(true);
    sound.update(lostState(state));
    audio.setBlocked(false);
    sound.unlock();
    sound.update(lostState(state));
    expect(audio.heard()).toEqual([]);
  });
});
