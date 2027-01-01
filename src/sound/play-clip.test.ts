import { describe, expect, it } from "vitest";
import { fakeAudio, testSounds } from "../testing/audio";
import { LOOP_FADE_MS, playClip } from "./play-clip";

describe("playClip", () => {
  it("plays a single sound at full loudness without fading and stops at its end", () => {
    const sounds = testSounds();
    const audio = fakeAudio(sounds);
    void audio.context.resume();

    playClip(
      audio.context,
      audio.context.destination,
      sounds,
      "game-over",
      0.6,
      false,
    );

    expect(audio.heard()).toEqual([
      { name: "game-over", isLoop: false, loudness: 0.6 },
    ]);

    // Stops automatically after its clip duration.
    const durationMs = (sounds.clip("game-over")!.length / sounds.rate) * 1000;
    audio.advance(durationMs + 1);
    expect(audio.heard()).toEqual([]);
  });

  it("stops a single sound immediately on stop()", () => {
    const sounds = testSounds();
    const audio = fakeAudio(sounds);
    void audio.context.resume();

    const playing = playClip(
      audio.context,
      audio.context.destination,
      sounds,
      "fanfare",
      0.8,
      false,
    );
    expect(audio.heard()).toHaveLength(1);
    playing.stop();
    expect(audio.heard()).toEqual([]);
    // Stopping twice does not throw.
    expect(() => playing.stop()).not.toThrow();
  });

  it("fades a loop in, keeps it playing, updates loudness, and fades it out on stop", () => {
    const sounds = testSounds();
    const audio = fakeAudio(sounds);
    void audio.context.resume();

    const playing = playClip(
      audio.context,
      audio.context.destination,
      sounds,
      "steps",
      0.8,
      true,
    );

    // Starts at 0 and ramps up during LOOP_FADE_MS.
    expect(audio.heard()[0].loudness).toBeCloseTo(0, 5);
    audio.advance(LOOP_FADE_MS / 2);
    expect(audio.heard()[0].loudness).toBeCloseTo(0.4, 2);
    audio.advance(LOOP_FADE_MS);
    expect(audio.heard()).toEqual([
      { name: "steps", isLoop: true, loudness: 0.8 },
    ]);

    // Keeps playing past one clip length.
    audio.advance(500);
    expect(audio.heard()).toEqual([
      { name: "steps", isLoop: true, loudness: 0.8 },
    ]);

    // Loudness can be changed while playing.
    playing.setLoudness(0.3);
    expect(audio.heard()[0].loudness).toBeCloseTo(0.3, 5);

    // Fades out over LOOP_FADE_MS and stops.
    playing.stop();
    audio.advance(LOOP_FADE_MS / 2);
    expect(audio.heard()).toHaveLength(1);
    expect(audio.heard()[0].loudness).toBeLessThan(0.3);
    expect(audio.heard()[0].loudness).toBeGreaterThan(0);

    audio.advance(LOOP_FADE_MS);
    expect(audio.heard()).toEqual([]);
    expect(() => playing.stop()).not.toThrow();
  });

  it("returns a silent Playing when the clip is missing or the browser throws", () => {
    const missing = testSounds(["steps", "game-over"]);
    const audio = fakeAudio(missing);
    void audio.context.resume();

    for (const [name, isLoop] of [
      ["steps", true],
      ["game-over", false],
    ] as const) {
      const playing = playClip(
        audio.context,
        audio.context.destination,
        missing,
        name,
        0.5,
        isLoop,
      );
      expect(audio.heard()).toEqual([]);
      expect(() => playing.setLoudness(0.2)).not.toThrow();
      expect(() => playing.stop()).not.toThrow();
    }

    const sounds = testSounds();
    const failing = fakeAudio(sounds);
    void failing.context.resume();

    for (const failure of ["create", "start"] as const) {
      failing.setFailing(failure, true);
      const playing = playClip(
        failing.context,
        failing.context.destination,
        sounds,
        "fanfare",
        0.7,
        false,
      );
      expect(failing.heard()).toEqual([]);
      expect(() => playing.setLoudness(0.4)).not.toThrow();
      expect(() => playing.stop()).not.toThrow();
      failing.setFailing(failure, false);
    }

    // Subsequent call works once errors clear.
    playClip(
      failing.context,
      failing.context.destination,
      sounds,
      "fanfare",
      0.7,
      false,
    );
    expect(failing.heard()).toEqual([
      { name: "fanfare", isLoop: false, loudness: 0.7 },
    ]);
  });

  it("fades a loop out from the loudness it has reached when it is stopped early", () => {
    const sounds = testSounds();
    const audio = fakeAudio(sounds);
    void audio.context.resume();
    const { context } = audio;
    const playing = playClip(
      context,
      context.destination,
      sounds,
      "steps",
      1,
      true,
    );
    audio.advance(LOOP_FADE_MS / 5);
    playing.stop();
    expect(audio.heard()[0].loudness).toBeCloseTo(0.2, 2);
    audio.advance(LOOP_FADE_MS + 0.1);
    expect(audio.heard()).toEqual([]);
  });
});
