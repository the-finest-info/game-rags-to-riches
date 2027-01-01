import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { convert, readWav } from "../scripts/assets/wav";
import { type SoundName, SOUNDS } from "../src/assets/sounds";
import { changeConfig, openGame } from "./config";

interface SoundSignature {
  readonly name: SoundName;
  readonly length: number;
  readonly hash: number;
}

interface SoundProbe {
  readonly music: {
    readonly isPlaying: boolean;
    readonly isLoop: boolean;
    readonly loudness: number;
    readonly src: string;
    readonly playCalls: number;
  } | null;
  readonly activeLoops: readonly (SoundName | "unknown")[];
  readonly startedSingles: readonly (SoundName | "unknown")[];
  readonly startedCount: number;
}

function hashSamples(samples: Int16Array): number {
  let hash = 2166136261;
  for (let i = 0; i < samples.length; i++) {
    hash ^= samples[i] & 0xffff;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}

function loadSignatures(names: readonly SoundName[]): SoundSignature[] {
  return names.map((name) => {
    const file = readFileSync(`sound/effects/${name}.wav`);
    const samples = convert(readWav(new Uint8Array(file)), SOUNDS[name].isLoop);
    return { name, length: samples.length, hash: hashSamples(samples) };
  });
}

const SIGNATURES = loadSignatures([
  "steps",
  "go-in",
  "come-out",
  "no-money",
  "robber-chase",
  "robber-steps",
  "robber-catches",
  "robber-runs",
]);

async function installSoundProbe(page: Page): Promise<void> {
  await page.addInitScript((signatures: readonly SoundSignature[]) => {
    const found: { music: HTMLAudioElement | null } = { music: null };
    let musicPlayCalls = 0;

    const origPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function play(this: HTMLMediaElement) {
      if (this instanceof HTMLAudioElement) {
        found.music = this;
        musicPlayCalls++;
      }
      return origPlay.call(this);
    };

    const identify = (buffer: AudioBuffer | null): SoundName | "unknown" => {
      if (!buffer) {
        return "unknown";
      }
      const data = buffer.getChannelData(0);
      let hash = 2166136261;
      for (let i = 0; i < data.length; i++) {
        const sample = Math.round(data[i] * 32768);
        hash ^= sample & 0xffff;
        hash = Math.imul(hash, 16777619) >>> 0;
      }
      return (
        signatures.find(
          (sig) => sig.length === data.length && sig.hash === hash,
        )?.name ?? "unknown"
      );
    };

    interface TrackedSource {
      readonly node: AudioBufferSourceNode;
      readonly name: SoundName | "unknown";
      readonly loop: boolean;
      stopped: boolean;
      stopTime?: number;
    }
    const sources: TrackedSource[] = [];

    const origStart = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function start(
      this: AudioBufferSourceNode,
      ...args: Parameters<AudioBufferSourceNode["start"]>
    ) {
      sources.push({
        node: this,
        name: identify(this.buffer),
        loop: this.loop,
        stopped: false,
      });
      this.addEventListener("ended", () => {
        const entry = sources.find((item) => item.node === this);
        if (entry) {
          entry.stopped = true;
        }
      });
      return origStart.apply(this, args);
    };

    const origStop = AudioBufferSourceNode.prototype.stop;
    AudioBufferSourceNode.prototype.stop = function stop(
      this: AudioBufferSourceNode,
      when?: number,
    ) {
      const entry = sources.find((item) => item.node === this);
      if (entry) {
        if (when === undefined) {
          entry.stopped = true;
        } else {
          entry.stopTime = when;
        }
      }
      return origStop.call(this, when);
    };

    (window as unknown as { __soundProbe: () => SoundProbe }).__soundProbe =
      () => {
        const activeLoops = sources
          .filter((entry) => {
            if (!entry.loop || entry.stopped) {
              return false;
            }
            return (
              entry.stopTime === undefined ||
              entry.node.context.currentTime < entry.stopTime
            );
          })
          .map((entry) => entry.name);
        const startedSingles = sources
          .filter((entry) => !entry.loop)
          .map((entry) => entry.name);
        const musicElement = found.music;
        return {
          music: musicElement
            ? {
                isPlaying: !musicElement.paused,
                isLoop: musicElement.loop,
                loudness: musicElement.muted ? 0 : musicElement.volume,
                src: musicElement.currentSrc || musicElement.src,
                playCalls: musicPlayCalls,
              }
            : null,
          activeLoops,
          startedSingles,
          startedCount: sources.length,
        };
      };
  }, SIGNATURES);
}

function probe(page: Page): Promise<SoundProbe> {
  return page.evaluate(() =>
    (window as unknown as { __soundProbe: () => SoundProbe }).__soundProbe(),
  );
}

async function expectStatusFitsCells(page: Page): Promise<void> {
  const overflows = await page.evaluate(() => {
    const status = document.querySelector("#status");
    if (!status) {
      return ["missing #status"];
    }
    const issues: string[] = [];
    for (const child of status.children) {
      const el = child as HTMLElement;
      if (el.scrollWidth > el.clientWidth + 1) {
        issues.push(
          `${el.className}: scrollWidth ${el.scrollWidth} > clientWidth ${el.clientWidth}`,
        );
      }
      if (el.scrollHeight > el.clientHeight + 1) {
        issues.push(
          `${el.className}: scrollHeight ${el.scrollHeight} > clientHeight ${el.clientHeight}`,
        );
      }
    }
    // The words stand in the cell of the clock; neither covers the other or the cell beside it.
    const textOf = (name: string) => {
      const range = document.createRange();
      range.selectNodeContents(status.querySelector(name)!);
      return range.getBoundingClientRect();
    };
    const words = textOf(".sound-off");
    const rest = status.querySelector(".rest")!.getBoundingClientRect();
    if (words.width > 0 && words.right >= textOf(".clock").left) {
      issues.push("the words cover the clock");
    }
    if (words.width > 0 && words.left <= rest.right) {
      issues.push("the words cover the meter for rest");
    }
    return issues;
  });
  expect(overflows).toEqual([]);
}

test("toggles M and S, keeps status texts inside cells, and remembers settings after reload", async ({
  page,
}) => {
  await installSoundProbe(page);
  await changeConfig(page, {});
  await openGame(page);

  const keys = page.locator(".sound-keys");
  const badge = page.locator(".sound-off");

  await expect(keys).toHaveText("M music off, S sound off");
  await expect(badge).toHaveText("");
  await expectStatusFitsCells(page);

  await page.keyboard.press("m");
  await expect(keys).toHaveText("M music on, S sound off");
  await expect(badge).toHaveText("MUSIC OFF");
  await expectStatusFitsCells(page);

  await page.keyboard.press("s");
  await expect(keys).toHaveText("M music on, S sound on");
  await expect(badge).toHaveText("SOUND OFF");
  await expectStatusFitsCells(page);

  await page.keyboard.press("m");
  await expect(keys).toHaveText("M music off, S sound on");
  await expect(badge).toHaveText("SOUND OFF");
  await expectStatusFitsCells(page);

  // The last state is remembered.
  await page.reload();
  await expect(page.locator("#title")).toContainText("new game");
  await page.keyboard.press("n");
  await expect(page.locator("#title")).toBeHidden();
  await expect(keys).toHaveText("M music off, S sound on");
  await expect(badge).toHaveText("SOUND OFF");
});

test("is silent on title screen, plays music in a loop during game, silences on M and end, and plays steps while walking", async ({
  page,
}) => {
  await installSoundProbe(page);
  await changeConfig(page, {});
  await page.goto("/");
  await expect(page.locator("#title")).toContainText("new game");

  const onTitle = await probe(page);
  expect(onTitle.music?.isPlaying ?? false).toBe(false);
  expect(onTitle.startedCount).toBe(0);

  await page.keyboard.press("n");
  await expect(page.locator("#title")).toBeHidden();
  await expect
    .poll(async () => (await probe(page)).music?.isPlaying)
    .toBe(true);
  const started = await probe(page);
  expect(started.music?.isLoop).toBe(true);
  expect(started.music?.loudness).toBeGreaterThan(0);
  expect(started.music?.src).toContain("music");

  await page.keyboard.down("ArrowRight");
  await expect
    .poll(async () => (await probe(page)).activeLoops.includes("steps"))
    .toBe(true);
  await page.keyboard.up("ArrowRight");
  await expect
    .poll(async () => (await probe(page)).activeLoops.includes("steps"))
    .toBe(false);

  await page.keyboard.press("m");
  await expect.poll(async () => (await probe(page)).music?.loudness).toBe(0);
  await page.keyboard.press("m");
  await expect
    .poll(async () => (await probe(page)).music?.loudness)
    .toBeGreaterThan(0);
});

test("stops music after the game ends", async ({ page }) => {
  await installSoundProbe(page);
  await changeConfig(page, {
    time: { daytimeHourSeconds: 0.2, nightHourSeconds: 0.2 },
    runDown: { fullFoodHours: 0.5, fullRestHours: 100, fullAlcoholHours: 0.5 },
  });
  await openGame(page);
  await expect(page.locator("#end")).toContainText("Game over", {
    timeout: 10_000,
  });
  await expect
    .poll(async () => (await probe(page)).music?.isPlaying)
    .toBe(false);
  // It was played before; the game can be over sooner than the test looks.
  expect((await probe(page)).music?.playCalls).toBeGreaterThan(0);
});

test("ignores M and S on the title screen and obeys them after the end", async ({
  page,
}) => {
  await installSoundProbe(page);
  await changeConfig(page, {
    time: { daytimeHourSeconds: 0.2, nightHourSeconds: 0.2 },
    runDown: { fullFoodHours: 0.5, fullRestHours: 100, fullAlcoholHours: 0.5 },
  });
  await page.goto("/");
  await expect(page.locator("#title")).toContainText("new game");
  await page.keyboard.press("m");
  await page.keyboard.press("s");
  await page.keyboard.press("n");
  await expect(page.locator("#title")).toBeHidden();
  const keys = page.locator(".sound-keys");
  await expect(keys).toHaveText("M music off, S sound off");

  await expect(page.locator("#end")).toContainText("Game over", {
    timeout: 10_000,
  });
  await page.keyboard.press("m");
  await expect(keys).toHaveText("M music on, S sound off");
  await page.keyboard.press("s");
  await expect(keys).toHaveText("M music on, S sound on");
});

test("plays no-money and not come-out when visiting a shop without money", async ({
  page,
}) => {
  await installSoundProbe(page);
  await changeConfig(page, {
    start: { moneyCents: 0, bottles: 0 },
    walking: { speedPixelsPerSecond: 200 },
    doorway: { enterDurationSeconds: 0.2, insideDurationSeconds: 0.2 },
  });
  await openGame(page);

  // Starts at x = 800; nightStore (open 24h) has its doorway at x = 902..926.
  await page.keyboard.down("ArrowRight");
  await expect
    .poll(
      async () => {
        await page.keyboard.press("ArrowUp");
        return (await probe(page)).startedSingles.includes("go-in");
      },
      { intervals: [50], timeout: 10_000 },
    )
    .toBe(true);
  await page.keyboard.up("ArrowRight");

  await expect
    .poll(async () => (await probe(page)).startedSingles.includes("no-money"), {
      timeout: 5_000,
    })
    .toBe(true);
  expect((await probe(page)).startedSingles).not.toContain("come-out");
});

test("plays robber-chase, robber-steps, robber-catches and robber-runs on a robbery", async ({
  page,
}) => {
  await installSoundProbe(page);
  await changeConfig(page, {
    time: { daytimeHourSeconds: 0.2, nightHourSeconds: 0.2 },
    robber: {
      speedPixelsPerSecond: 120,
      chaseSeconds: 10,
      dayChancePercent: 100,
      nightChancePercent: 100,
    },
    start: {
      moneyCents: 1200,
      haircutDays: 5,
      food: 100,
      rest: 100,
      alcohol: 0,
    },
    runDown: { fullFoodHours: 1e9, fullRestHours: 1e9 },
  });
  await openGame(page);

  await expect
    .poll(async () => {
      const { activeLoops } = await probe(page);
      return (
        activeLoops.includes("robber-chase") &&
        activeLoops.includes("robber-steps")
      );
    })
    .toBe(true);

  await expect(page.locator("#news")).toContainText("A robber took $12.00.", {
    timeout: 10_000,
  });

  const after = await probe(page);
  expect(
    after.startedSingles.filter((name) => name === "robber-catches"),
  ).toHaveLength(1);
  expect(
    after.startedSingles.filter((name) => name === "robber-runs"),
  ).toHaveLength(1);
  await expect
    .poll(async () => (await probe(page)).activeLoops.includes("robber-chase"))
    .toBe(false);
});
