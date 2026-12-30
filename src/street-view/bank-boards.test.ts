import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { cities } from "../rules/cities";
import { type GameState, startGame } from "../rules/game";
import { VIEW_WIDTH } from "../rules/map";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { drawText } from "./font";
import { fronts } from "./fronts";
import { daytime, night } from "./palette";
import { GROUND_Y } from "./parts";
import { createStreetView, VIEW_HEIGHT } from "./street-view";

const middle = VIEW_WIDTH / 2;

function recordingCanvas() {
  const pixels = new Array<string | undefined>(VIEW_WIDTH * VIEW_HEIGHT).fill(
    undefined,
  );
  const context = {
    fillStyle: "",
    fillRect(x: number, y: number, width: number, height: number) {
      for (const value of [x, y, width, height]) {
        expect(Number.isInteger(value)).toBe(true);
      }
      const right = Math.min(x + width, VIEW_WIDTH);
      const bottom = Math.min(y + height, VIEW_HEIGHT);
      for (let py = Math.max(y, 0); py < bottom; py++) {
        for (let px = Math.max(x, 0); px < right; px++) {
          pixels[py * VIEW_WIDTH + px] = this.fillStyle;
        }
      }
    },
  };
  const canvas = { width: 0, height: 0, getContext: () => context };
  return {
    canvas: canvas as unknown as HTMLCanvasElement,
    at: (x: number, y: number) => pixels[y * VIEW_WIDTH + x],
    count: () => pixels.filter(Boolean).length,
    picture: () => pixels.join(),
  };
}

function draw(
  x: number,
  character: Partial<GameState["character"]> = {},
  time: number | Partial<GameState["time"]> = 12,
  config = testConfig,
) {
  const recording = recordingCanvas();
  const state = startGame(config, seededRandom());
  createStreetView(recording.canvas, config).draw({
    ...state,
    time: {
      ...state.time,
      ...(typeof time === "number" ? { hour: time } : time),
    },
    character: { ...state.character, x, ...character },
  });
  return recording;
}

function bankBuilding() {
  let cityStart = 0;
  for (const { buildings, length, openLand } of cities) {
    for (const building of buildings) {
      if (building.doorway?.place === "bank") {
        return {
          ...building,
          doorway: building.doorway,
          start: cityStart + building.x,
        };
      }
    }
    cityStart += length + openLand.length;
  }
  throw new Error("there is no bank");
}

function shape(pixels: readonly (readonly [number, number])[]): string[] {
  if (pixels.length === 0) {
    return [];
  }
  const left = Math.min(...pixels.map(([x]) => x));
  const top = Math.min(...pixels.map(([, y]) => y));
  return pixels.map(([x, y]) => `${x - left},${y - top}`).sort();
}

function shapeOfText(text: string): string[] {
  const pixels: [number, number][] = [];
  drawText(
    (x, y, width, height) => {
      for (let i = 0; i < width * height; i++) {
        pixels.push([x + (i % width), y + Math.floor(i / width)]);
      }
    },
    text,
    0,
    0,
    2,
  );
  return shape(pixels);
}

function textIn(
  recording: ReturnType<typeof draw>,
  colour: string,
  left: number,
  right: number,
  top: number,
  bottom: number,
): string[] {
  const pixels: [number, number][] = [];
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      if (recording.at(x, y) === colour) {
        pixels.push([x, y]);
      }
    }
  }
  return shape(pixels);
}

function drawBank(hour: number, config: Config = testConfig) {
  const { id, start, width, doorway } = bankBuilding();
  const { height } = fronts[id];
  const camera = Math.round(start + width / 2);
  const recording = draw(
    camera,
    {
      activity: {
        kind: "inside",
        elapsedMs: 0,
        durationMs: 1000,
        place: "bank",
        traded: false,
      },
    },
    hour,
    config,
  );
  const left = Math.max(middle + (start - camera), 0);
  const doorLeft = middle + (start + doorway.x - camera);
  const right = Math.min(middle + (start + width - camera), VIEW_WIDTH);
  const palette = hour >= 7 && hour < 20 ? daytime : night;
  return { recording, left, doorLeft, right, height, palette };
}

describe("bank front, boards and dark picture", () => {
  it("gives the bank front the sign BANK and at least 84 pixels of height", () => {
    const { id } = bankBuilding();
    expect(fronts[id].height).toBeGreaterThanOrEqual(84);
    expect(fronts[id].height).toBeLessThanOrEqual(GROUND_Y - 3);
    expect(fronts[id].sign).toBe("BANK");
  });

  it.each([12, 22])(
    "shows hours, BANK and interest boards at %d o'clock",
    (hour) => {
      const { recording, left, doorLeft, palette } = drawBank(hour);
      const band = (top: number, bottom: number) =>
        textIn(recording, palette.signText, left, doorLeft, top, bottom);

      expect(band(GROUND_Y - 80, GROUND_Y - 65)).toEqual(
        shapeOfText("9AM-8PM"),
      );
      expect(band(GROUND_Y - 62, GROUND_Y - 47)).toEqual(shapeOfText("BANK"));
      expect(band(GROUND_Y - 42, GROUND_Y - 27)).toEqual(
        shapeOfText("INTEREST"),
      );
      expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual(
        shapeOfText("2% A DAY"),
      );
    },
  );

  it.each([
    [0, "0% A DAY"],
    [0.5, "0.5% A DAY"],
    [0.57, "0.57% A DAY"],
    [3, "3% A DAY"],
    [100, "100% A DAY"],
  ])("formats interest rate %s as %s", (interestPercent, expected) => {
    const config: Config = {
      ...testConfig,
      bank: { ...testConfig.bank, interestPercent },
    };
    const { recording, left, doorLeft, palette } = drawBank(12, config);
    expect(
      textIn(
        recording,
        palette.signText,
        left,
        doorLeft,
        GROUND_Y - 27,
        GROUND_Y - 12,
      ),
    ).toEqual(shapeOfText(expected));
  });

  it.each([12, 22])(
    "fits the widest hours and interest boards inside the front and left of the door at %d o'clock",
    (hour) => {
      const wide: Config = {
        ...testConfig,
        bank: {
          opensAt: 10,
          closesAt: 23,
          openDays: 5,
          interestPercent: 99.99,
        },
      };
      const { recording, left, doorLeft, right, height, palette } = drawBank(
        hour,
        wide,
      );
      const band = (top: number, bottom: number) =>
        textIn(recording, palette.signText, left, doorLeft, top, bottom);

      expect(band(GROUND_Y - 80, GROUND_Y - 65)).toEqual(
        shapeOfText("MON-FRI 10AM-11PM"),
      );
      expect(band(GROUND_Y - 42, GROUND_Y - 27)).toEqual(
        shapeOfText("INTEREST"),
      );
      expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual(
        shapeOfText("99.99% A DAY"),
      );

      for (let y = 0; y < GROUND_Y; y++) {
        for (let x = doorLeft; x < right; x++) {
          const colour = recording.at(x, y);
          expect(colour, `bank at ${x},${y}`).not.toBe(palette.sign);
          expect(colour, `bank at ${x},${y}`).not.toBe(palette.signText);
        }
      }
      for (let y = 0; y < GROUND_Y - height; y++) {
        for (let x = left; x < right; x++) {
          const colour = recording.at(x, y);
          expect(colour, `bank above front at ${x},${y}`).not.toBe(
            palette.sign,
          );
          expect(colour, `bank above front at ${x},${y}`).not.toBe(
            palette.signText,
          );
        }
      }
    },
  );

  it("shows open and closed doors and fills the picture dark while banking", () => {
    const { start, doorway } = bankBuilding();
    const doorMid = start + doorway.x + doorway.width / 2;
    const doorColour = (hour: number) =>
      draw(doorMid - 50, {}, hour).at(middle + 50, GROUND_Y - 30);
    expect([
      doorColour(8),
      doorColour(9),
      doorColour(19),
      doorColour(20),
    ]).toEqual([
      daytime.door,
      daytime.doorLight,
      daytime.doorLight,
      night.door,
    ]);

    const dark = draw(doorMid, {
      activity: { kind: "banking", amount: 5, walk: null },
    });
    expect(dark.count()).toBe(VIEW_WIDTH * VIEW_HEIGHT);
    const colours = new Set(dark.picture().split(","));
    expect(colours.size).toBe(1);
    expect([...colours][0]).toMatch(/^#([0-2].){3}$/);
  });
});
