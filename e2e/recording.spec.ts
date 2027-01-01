import { expect, test } from "@playwright/test";
import { SAMPLE_RATE, type SoundName, SOUNDS } from "../src/assets/sounds";
import { MARK, MARK_SAMPLES, TONE, toneOf } from "../src/testing/sound-folder";

const RECORDING_RATE = 44_100;
const NAMES = Object.keys(SOUNDS) as SoundName[];

function goertzelPower(
  samples: readonly number[],
  start: number,
  length: number,
  frequency: number,
): number {
  const omega = (2 * Math.PI * frequency) / RECORDING_RATE;
  const coeff = 2 * Math.cos(omega);
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < length; i++) {
    s0 = samples[start + i] + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return s1 * s1 + s2 * s2 - coeff * s1 * s2;
}

test("records every sound once, in a loop, and two at the same time", async ({
  page,
}) => {
  await page.goto("/");

  const record = (
    plays: readonly { readonly name: SoundName; readonly isLoop: boolean }[],
    seconds: number,
    loudness = 1,
  ) =>
    page.evaluate(
      async ({ plays, seconds, loudness }) => {
        const mod = (await import(
          /* @vite-ignore */ "/src/testing/recording.ts"
        )) as {
          record(
            plays: readonly {
              readonly name: SoundName;
              readonly isLoop: boolean;
            }[],
            seconds: number,
            loudness?: number,
          ): Promise<number[]>;
        };
        return mod.record(plays, seconds, loudness);
      },
      { plays, seconds, loudness },
    );

  const markLen = Math.floor((MARK_SAMPLES * RECORDING_RATE) / SAMPLE_RATE);

  for (const name of NAMES) {
    const { frequency, samples: srcSamples } = toneOf(name);
    const duration = srcSamples / SAMPLE_RATE;
    const expectedLen = Math.round(duration * RECORDING_RATE);

    // Once: mark at start, tone in middle, negative mark at end, silence afterwards.
    const once = await record([{ name, isLoop: false }], duration + 0.05);
    const startMark = once.slice(5, markLen - 5);
    expect(Math.max(...startMark), `${name} start mark`).toBeGreaterThan(
      MARK * 0.7,
    );
    const endMark = once.slice(expectedLen - markLen + 5, expectedLen - 5);
    expect(Math.min(...endMark), `${name} end mark`).toBeLessThan(-MARK * 0.7);

    // Silence after the clip ends.
    const afterEnd = once.slice(expectedLen + 20);
    expect(
      Math.max(...afterEnd.map(Math.abs)),
      `${name} silence after end`,
    ).toBeLessThan(0.01);

    // Dominant tone in the middle.
    const midStart = markLen + 50;
    const midLen = expectedLen - 2 * markLen - 100;
    const power = goertzelPower(once, midStart, midLen, frequency);
    const wrong = goertzelPower(once, midStart, midLen, frequency + 65);
    expect(power, `${name} tone`).toBeGreaterThan(wrong * 50);

    // Loop: seamless transition from end of round 1 (-MARK) to start of round 2 (+MARK).
    const looped = await record([{ name, isLoop: true }], duration * 2 + 0.05);
    const beforeSeam = looped.slice(expectedLen - markLen + 5, expectedLen - 5);
    const afterSeam = looped.slice(expectedLen + 5, expectedLen + markLen - 5);
    expect(Math.min(...beforeSeam), `${name} loop before seam`).toBeLessThan(
      -MARK * 0.7,
    );
    expect(Math.max(...afterSeam), `${name} loop after seam`).toBeGreaterThan(
      MARK * 0.7,
    );

    // No gap at the seam itself: signal jumps straight from negative to positive mark.
    const seamWindow = looped.slice(expectedLen - 10, expectedLen + 10);
    expect(Math.min(...seamWindow), `${name} seam neg`).toBeLessThan(-TONE);
    expect(Math.max(...seamWindow), `${name} seam pos`).toBeGreaterThan(TONE);

    // Tone in the second round.
    const round2Start = expectedLen + markLen + 50;
    const round2Power = goertzelPower(looped, round2Start, midLen, frequency);
    const round2Wrong = goertzelPower(
      looped,
      round2Start,
      midLen,
      frequency + 65,
    );
    expect(round2Power, `${name} round 2 tone`).toBeGreaterThan(
      round2Wrong * 50,
    );
  }

  // Two sounds at the same time: both frequencies present.
  const [first, second] = NAMES;
  const { frequency: f1, samples: s1 } = toneOf(first);
  const { frequency: f2, samples: s2 } = toneOf(second);
  const shorter = Math.min(s1, s2) / SAMPLE_RATE;
  const both = await record(
    [
      { name: first, isLoop: false },
      { name: second, isLoop: false },
    ],
    shorter,
    0.5,
  );
  const midStart = markLen + 50;
  const midLen = Math.floor(shorter * RECORDING_RATE) - 2 * markLen - 100;
  const p1 = goertzelPower(both, midStart, midLen, f1);
  const p2 = goertzelPower(both, midStart, midLen, f2);
  const pOther = goertzelPower(both, midStart, midLen, (f1 + f2) / 2);
  expect(p1).toBeGreaterThan(pOther * 20);
  expect(p2).toBeGreaterThan(pOther * 20);
});
