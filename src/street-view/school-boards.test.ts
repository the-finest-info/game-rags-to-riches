import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { cities, type SchoolKind } from "../rules/cities";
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

/** A canvas that keeps the colour of every pixel drawn on it. */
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

function schoolBuilding(school: SchoolKind) {
  let cityStart = 0;
  for (const { buildings, length, openLand } of cities) {
    for (const building of buildings) {
      if (building.doorway?.place === school) {
        return {
          ...building,
          doorway: building.doorway,
          start: cityStart + building.x,
        };
      }
    }
    cityStart += length + openLand.length;
  }
  throw new Error(`there is no ${school}`);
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

/** Draws a school front without the character covering it, centred so boards and doorway are visible. */
function drawSchool(
  school: SchoolKind,
  hour: number,
  config: Config = testConfig,
) {
  const { start, width, doorway } = schoolBuilding(school);
  const { height } = fronts[school];
  const camera = Math.round(
    width <= VIEW_WIDTH ? start + width / 2 : start + doorway.x - 60,
  );
  const recording = draw(
    camera,
    {
      activity: {
        kind: "inside",
        elapsedMs: 0,
        durationMs: 1000,
        place: school,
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

describe("school and college fronts and boards", () => {
  it("gives both fronts a height of at least 116 pixels inside the canvas", () => {
    for (const school of ["highSchool", "college"] as const) {
      expect(fronts[school].height, school).toBeGreaterThanOrEqual(116);
      expect(fronts[school].height, school).toBeLessThanOrEqual(GROUND_Y - 3);
    }
  });

  it.each([12, 22])(
    "shows the sign and boards of the high school at %d o'clock",
    (hour) => {
      const { recording, left, doorLeft, height, palette } = drawSchool(
        "highSchool",
        hour,
      );
      const band = (top: number, bottom: number) =>
        textIn(recording, palette.signText, left, doorLeft, top, bottom);

      expect(band(GROUND_Y - height, GROUND_Y - 80)).toEqual([]);
      expect(band(GROUND_Y - 80, GROUND_Y - 65)).toEqual(
        shapeOfText("MON-FRI 8AM-9AM"),
      );
      expect(band(GROUND_Y - 62, GROUND_Y - 47)).toEqual(
        shapeOfText("HIGH SCHOOL"),
      );
      expect(band(GROUND_Y - 42, GROUND_Y - 27)).toEqual(shapeOfText("FREE"));
      expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual(shapeOfText("TO 3PM"));
    },
  );

  it.each([12, 22])(
    "shows the sign, diploma board and offer boards of the college at %d o'clock",
    (hour) => {
      const { recording, left, doorLeft, height, palette } = drawSchool(
        "college",
        hour,
      );
      const band = (top: number, bottom: number) =>
        textIn(recording, palette.signText, left, doorLeft, top, bottom);

      expect(band(GROUND_Y - height, GROUND_Y - 80)).toEqual(
        shapeOfText("HIGH SCHOOL"),
      );
      expect(band(GROUND_Y - 80, GROUND_Y - 65)).toEqual(
        shapeOfText("MON-FRI 10AM-11AM"),
      );
      expect(band(GROUND_Y - 62, GROUND_Y - 47)).toEqual(
        shapeOfText("COLLEGE"),
      );
      expect(band(GROUND_Y - 42, GROUND_Y - 27)).toEqual(
        shapeOfText("BUSINESS"),
      );
      expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual(
        shapeOfText("$21 TO 6PM"),
      );
    },
  );

  it.each([12, 22])(
    "fits the longest configured texts inside each front and left of its door at %d o'clock",
    (hour) => {
      const wide: Config = {
        ...testConfig,
        highSchool: {
          ...testConfig.highSchool,
          startsAt: 10,
          hours: 2,
          onTimeHours: 1,
        },
        college: {
          ...testConfig.college,
          startsAt: 10,
          hours: 2,
          onTimeHours: 1,
          priceCents: 99999,
          title: "WWWWWWWWWWWWWW",
        },
      };
      for (const school of ["highSchool", "college"] as const) {
        const { recording, left, doorLeft, right, height, palette } =
          drawSchool(school, hour, wide);
        const band = (top: number, bottom: number) =>
          textIn(recording, palette.signText, left, doorLeft, top, bottom);
        expect(band(GROUND_Y - 80, GROUND_Y - 65)).toEqual(
          shapeOfText("MON-FRI 10AM-11AM"),
        );
        if (school === "highSchool") {
          expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual(
            shapeOfText("TO 12PM"),
          );
        } else {
          expect(band(GROUND_Y - height, GROUND_Y - 80)).toEqual(
            shapeOfText("HIGH SCHOOL"),
          );
          expect(band(GROUND_Y - 42, GROUND_Y - 27)).toEqual(
            shapeOfText("WWWWWWWWWWWWWW"),
          );
          expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual(
            shapeOfText("$999.99 TO 12PM"),
          );
        }

        // No board pixel bleeds onto or past the doorway, nor above the front.
        for (let y = 0; y < GROUND_Y; y++) {
          for (let x = doorLeft; x < right; x++) {
            const colour = recording.at(x, y);
            expect(colour, `${school} at ${x},${y}`).not.toBe(palette.sign);
            expect(colour, `${school} at ${x},${y}`).not.toBe(palette.signText);
          }
        }
        for (let y = 0; y < GROUND_Y - height; y++) {
          for (let x = left; x < right; x++) {
            const colour = recording.at(x, y);
            expect(colour, `${school} above front at ${x},${y}`).not.toBe(
              palette.sign,
            );
            expect(colour, `${school} above front at ${x},${y}`).not.toBe(
              palette.signText,
            );
          }
        }
      }
    },
  );

  it("formats midnight and post-midnight end hours on the boards", () => {
    const midnight: Config = {
      ...testConfig,
      highSchool: { ...testConfig.highSchool, startsAt: 16, hours: 8 },
      college: {
        ...testConfig.college,
        startsAt: 20,
        hours: 6,
        priceCents: 2050,
      },
    };
    const high = drawSchool("highSchool", 12, midnight);
    expect(
      textIn(
        high.recording,
        high.palette.signText,
        high.left,
        high.doorLeft,
        GROUND_Y - 27,
        GROUND_Y - 12,
      ),
    ).toEqual(shapeOfText("TO 12AM"));

    const college = drawSchool("college", 12, midnight);
    expect(
      textIn(
        college.recording,
        college.palette.signText,
        college.left,
        college.doorLeft,
        GROUND_Y - 27,
        GROUND_Y - 12,
      ),
    ).toEqual(shapeOfText("$20.50 TO 2AM"));
  });

  it("shows open and closed doors for both schools", () => {
    const doorColour = (school: SchoolKind, day: number, hour: number) => {
      const { start, doorway } = schoolBuilding(school);
      const doorMid = start + doorway.x + doorway.width / 2;
      const recording = draw(doorMid - 50, {}, { day, hour });
      return recording.at(middle + 50, GROUND_Y - 30);
    };
    expect([
      doorColour("highSchool", 1, 7),
      doorColour("highSchool", 1, 8),
      doorColour("highSchool", 1, 9),
      doorColour("highSchool", 6, 8),
    ]).toEqual([daytime.door, daytime.doorLight, daytime.door, daytime.door]);
    expect([
      doorColour("college", 1, 9),
      doorColour("college", 1, 10),
      doorColour("college", 1, 11),
      doorColour("college", 6, 10),
    ]).toEqual([daytime.door, daytime.doorLight, daytime.door, daytime.door]);
  });

  it.each(["highSchool", "college"] as const)(
    "fills the street with the single dark colour while learning at %s",
    (school) => {
      const { start } = schoolBuilding(school);
      const recording = draw(start + 100, {
        activity: {
          kind: "working",
          job: school,
          elapsedMs: 500,
          durationMs: 2000,
        },
      });
      expect(recording.count()).toBe(VIEW_WIDTH * VIEW_HEIGHT);
      const colours = new Set(recording.picture().split(","));
      expect(colours.size).toBe(1);
      expect([...colours][0]).toMatch(/^#([0-2].){3}$/);
    },
  );
});
