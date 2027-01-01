import { expect, type Page, test } from "@playwright/test";
import { changeConfig, openGame } from "./config";

interface SoundProbe {
  readonly music: {
    readonly isPlaying: boolean;
    readonly isLoop: boolean;
    readonly loudness: number;
    readonly src: string;
    readonly playCalls: number;
  } | null;
  readonly activeLoops: number;
  readonly startedCount: number;
}

async function installSoundProbe(page: Page): Promise<void> {
  await page.addInitScript(() => {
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

    interface TrackedSource {
      readonly node: AudioBufferSourceNode;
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
      sources.push({ node: this, loop: this.loop, stopped: false });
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
        const activeLoops = sources.filter((entry) => {
          if (!entry.loop || entry.stopped) {
            return false;
          }
          return (
            entry.stopTime === undefined ||
            entry.node.context.currentTime < entry.stopTime
          );
        }).length;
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
          startedCount: sources.length,
        };
      };
  });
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

  // State 1: both on
  await expect(keys).toHaveText("M music off, S sound off");
  await expect(badge).toHaveText("");
  await expectStatusFitsCells(page);

  // State 2: music off
  await page.keyboard.press("m");
  await expect(keys).toHaveText("M music on, S sound off");
  await expect(badge).toHaveText("MUSIC OFF");
  await expectStatusFitsCells(page);

  // State 3: both off
  await page.keyboard.press("s");
  await expect(keys).toHaveText("M music on, S sound on");
  await expect(badge).toHaveText("SOUND OFF");
  await expectStatusFitsCells(page);

  // State 4: sound off, music on
  await page.keyboard.press("m");
  await expect(keys).toHaveText("M music off, S sound on");
  await expect(badge).toHaveText("SOUND OFF");
  await expectStatusFitsCells(page);

  // Reload remembers state 4.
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

  // Silent on the title screen.
  const onTitle = await probe(page);
  expect(onTitle.music?.isPlaying ?? false).toBe(false);
  expect(onTitle.startedCount).toBe(0);

  // Start game: music plays in a loop.
  await page.keyboard.press("n");
  await expect(page.locator("#title")).toBeHidden();
  await expect
    .poll(async () => (await probe(page)).music?.isPlaying)
    .toBe(true);
  const started = await probe(page);
  expect(started.music?.isLoop).toBe(true);
  expect(started.music?.loudness).toBeGreaterThan(0);
  expect(started.music?.src).toContain("music");

  // Steps while walking, silent while standing.
  await page.keyboard.down("ArrowRight");
  await expect
    .poll(async () => (await probe(page)).activeLoops)
    .toBeGreaterThanOrEqual(1);
  await page.keyboard.up("ArrowRight");
  await expect.poll(async () => (await probe(page)).activeLoops).toBe(0);

  // M silences music.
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
