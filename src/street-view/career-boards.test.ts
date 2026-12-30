import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { CAREER } from "../rules/career";
import { type CareerJob, cities } from "../rules/cities";
import { type GameState, type PlayerState, startGame } from "../rules/game";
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
  career: Partial<PlayerState["career"]> = {},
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
    player: {
      ...state.player,
      career: { ...state.player.career, ...career },
    },
  });
  return recording;
}

function jobBuilding(job: CareerJob) {
  let cityStart = 0;
  for (const { buildings, length, openLand } of cities) {
    for (const building of buildings) {
      if (building.doorway?.place === job) {
        return {
          ...building,
          doorway: building.doorway,
          start: cityStart + building.x,
        };
      }
    }
    cityStart += length + openLand.length;
  }
  throw new Error(`there is no ${job}`);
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

function drawJob(
  job: CareerJob,
  hour: number,
  config: Config = testConfig,
  career: Partial<PlayerState["career"]> = {},
  day = 1,
) {
  const { id, start, width, doorway } = jobBuilding(job);
  const { height } = fronts[id];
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
        place: job,
        traded: false,
      },
    },
    { day, hour },
    config,
    career,
  );
  const left = Math.max(middle + (start - camera), 0);
  const doorLeft = middle + (start + doorway.x - camera);
  const right = Math.min(middle + (start + width - camera), VIEW_WIDTH);
  const palette = hour >= 7 && hour < 20 ? daytime : night;
  return { recording, left, doorLeft, right, height, palette };
}

describe("regular job fronts and boards", () => {
  it("gives every regular job front a sign and at least 116 pixels of height", () => {
    for (const job of CAREER) {
      const { id } = jobBuilding(job);
      expect(fronts[id].height, id).toBeGreaterThanOrEqual(116);
      expect(fronts[id].height, id).toBeLessThanOrEqual(GROUND_Y - 3);
      expect(fronts[id].sign, id).toBeTruthy();
    }
  });

  const expectedBoards: Record<
    CareerJob,
    {
      readonly conditions: readonly string[];
      readonly offer: readonly string[];
    }
  > = {
    packer: {
      conditions: ["HIGH SCHOOL"],
      offer: ["PACKER", "$50 TO 3PM"],
    },
    clerk: {
      conditions: ["HIGH SCHOOL", "3 DAYS PACKER"],
      offer: ["CLERK", "$100 TO 4PM"],
    },
    manager: {
      conditions: ["COLLEGE", "4 DAYS CLERK"],
      offer: ["MANAGER", "$1000 TO 5PM"],
    },
    director: {
      conditions: ["COLLEGE", "5 DAYS MANAGER"],
      offer: ["DIRECTOR", "$5000 TO 6PM"],
    },
  };

  it.each(CAREER.flatMap((job) => [12, 22].map((hour) => ({ job, hour }))))(
    "shows the boards of $job at $hour o'clock",
    ({ job, hour }) => {
      const { recording, left, doorLeft, height, palette } = drawJob(job, hour);
      const band = (top: number, bottom: number) =>
        textIn(recording, palette.signText, left, doorLeft, top, bottom);

      const { conditions, offer } = expectedBoards[job];
      const shownConditions = [
        band(GROUND_Y - height, GROUND_Y - 97),
        band(GROUND_Y - 97, GROUND_Y - 80),
      ].filter((pixels) => pixels.length > 0);
      expect(shownConditions).toEqual(conditions.map(shapeOfText));
      expect(band(GROUND_Y - 80, GROUND_Y - 65)).toEqual(
        shapeOfText("MON-FRI 8AM-9AM"),
      );
      expect(band(GROUND_Y - 42, GROUND_Y - 27)).toEqual(shapeOfText(offer[0]));
      expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual(shapeOfText(offer[1]));
    },
  );

  it("writes singular 1 DAY and omits the second line when daysBefore is 0", () => {
    const oneDay: Config = {
      ...testConfig,
      clerk: { ...testConfig.clerk, daysBefore: 1 },
    };
    const { recording, left, doorLeft, height, palette } = drawJob(
      "clerk",
      12,
      oneDay,
    );
    const band = (top: number, bottom: number) =>
      textIn(recording, palette.signText, left, doorLeft, top, bottom);
    expect([
      band(GROUND_Y - height, GROUND_Y - 97),
      band(GROUND_Y - 97, GROUND_Y - 80),
    ]).toEqual([shapeOfText("HIGH SCHOOL"), shapeOfText("1 DAY PACKER")]);

    const zeroDays: Config = {
      ...testConfig,
      clerk: { ...testConfig.clerk, daysBefore: 0 },
    };
    const noSecond = drawJob("clerk", 12, zeroDays);
    const bandZero = (top: number, bottom: number) =>
      textIn(
        noSecond.recording,
        noSecond.palette.signText,
        noSecond.left,
        noSecond.doorLeft,
        top,
        bottom,
      );
    expect(bandZero(GROUND_Y - noSecond.height, GROUND_Y - 97)).toEqual([]);
    expect(bandZero(GROUND_Y - 97, GROUND_Y - 80)).toEqual(
      shapeOfText("HIGH SCHOOL"),
    );
  });

  it.each([12, 22])(
    "shows BLOCKED TO MONDAY while a job is blocked at %d o'clock",
    (hour) => {
      const blocked = {
        blockedUntilDay: { packer: 0, clerk: 8, manager: 0, director: 0 },
      };
      const whileBlocked = drawJob("clerk", hour, testConfig, blocked, 2);
      const band = (top: number, bottom: number) =>
        textIn(
          whileBlocked.recording,
          whileBlocked.palette.signText,
          whileBlocked.left,
          whileBlocked.doorLeft,
          top,
          bottom,
        );
      expect(band(GROUND_Y - whileBlocked.height, GROUND_Y - 97)).toEqual([]);
      expect(band(GROUND_Y - 97, GROUND_Y - 80)).toEqual(
        shapeOfText("BLOCKED TO MONDAY"),
      );

      // Once Monday arrives (day 8), the normal condition board returns.
      const unblocked = drawJob("clerk", hour, testConfig, blocked, 8);
      expect(
        textIn(
          unblocked.recording,
          unblocked.palette.signText,
          unblocked.left,
          unblocked.doorLeft,
          GROUND_Y - 97,
          GROUND_Y - 80,
        ),
      ).toEqual(shapeOfText("3 DAYS PACKER"));
    },
  );

  it.each([12, 22])(
    "fits the longest titles, pay and hours inside the front and left of the door at %d o'clock",
    (hour) => {
      const wide: Config = {
        ...testConfig,
        manager: { ...testConfig.manager, title: "WWWWWWWWW" },
        director: {
          ...testConfig.director,
          startsAt: 10,
          hours: 2,
          title: "VVVVVVVVV",
          payCents: 9999999,
          daysBefore: 99,
        },
        regularWork: { ...testConfig.regularWork, onTimeHours: 1 },
      };
      const { recording, left, doorLeft, right, height, palette } = drawJob(
        "director",
        hour,
        wide,
      );
      const band = (top: number, bottom: number) =>
        textIn(recording, palette.signText, left, doorLeft, top, bottom);
      expect(band(GROUND_Y - height, GROUND_Y - 97)).toEqual(
        shapeOfText("COLLEGE"),
      );
      expect(band(GROUND_Y - 97, GROUND_Y - 80)).toEqual(
        shapeOfText("99 DAYS WWWWWWWWW"),
      );
      expect(band(GROUND_Y - 80, GROUND_Y - 65)).toEqual(
        shapeOfText("MON-FRI 10AM-11AM"),
      );
      expect(band(GROUND_Y - 42, GROUND_Y - 27)).toEqual(
        shapeOfText("VVVVVVVVV"),
      );
      expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual(
        shapeOfText("$99999.99 TO 12PM"),
      );

      for (let y = 0; y < GROUND_Y; y++) {
        for (let x = doorLeft; x < right; x++) {
          const colour = recording.at(x, y);
          expect(colour, `director at ${x},${y}`).not.toBe(palette.sign);
          expect(colour, `director at ${x},${y}`).not.toBe(palette.signText);
        }
      }
      for (let y = 0; y < GROUND_Y - height; y++) {
        for (let x = left; x < right; x++) {
          const colour = recording.at(x, y);
          expect(colour, `director above front at ${x},${y}`).not.toBe(
            palette.sign,
          );
          expect(colour, `director above front at ${x},${y}`).not.toBe(
            palette.signText,
          );
        }
      }
    },
  );

  it("shows open and closed doors and dark street while working a regular job", () => {
    const { start, doorway } = jobBuilding("packer");
    const doorMid = start + doorway.x + doorway.width / 2;
    const doorColour = (day: number, hour: number) =>
      draw(doorMid - 50, {}, { day, hour }).at(middle + 50, GROUND_Y - 30);
    expect([
      doorColour(1, 7),
      doorColour(1, 8),
      doorColour(1, 9),
      doorColour(6, 8),
    ]).toEqual([daytime.door, daytime.doorLight, daytime.door, daytime.door]);

    const dark = draw(doorMid, {
      activity: {
        kind: "working",
        job: "packer",
        elapsedMs: 500,
        durationMs: 2000,
      },
    });
    expect(dark.count()).toBe(VIEW_WIDTH * VIEW_HEIGHT);
    const colours = new Set(dark.picture().split(","));
    expect(colours.size).toBe(1);
    expect([...colours][0]).toMatch(/^#([0-2].){3}$/);
  });
});
