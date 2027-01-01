import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { cities } from "../rules/cities";
import { type GameState, startGame } from "../rules/game";
import { VIEW_WIDTH } from "../rules/map";
import { realArtwork } from "../testing/artwork";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { coveredPlaces, doorAt, readText } from "../testing/street";
import { recordingSurface } from "../testing/surface";
import { names } from "./fronts";
import { GROUND_Y } from "./parts";
import { createStreetView, VIEW_HEIGHT } from "./street-view";

const middle = VIEW_WIDTH / 2;

function draw(
  x: number,
  character: Partial<GameState["character"]> = {},
  time: number | Partial<GameState["time"]> = 12,
  config = testConfig,
) {
  const recording = recordingSurface();
  const state = startGame(config, seededRandom());
  createStreetView(recording.surface, config, realArtwork()).draw({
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

function drawBank(hour: number, config: Config = testConfig) {
  const { id, start, width, doorway } = bankBuilding();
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
        refusal: null,
      },
    },
    hour,
    config,
  );
  const left = Math.max(middle + (start - camera), 0);
  const doorLeft = middle + (start + doorway.x - camera);
  const isDay = hour >= 7 && hour < 20;
  /** Where something covers the front at its door, right of it or above it. */
  const covered = () =>
    coveredPlaces(recording, id, middle + start - camera, doorway.x, isDay);
  return { recording, left, doorLeft, covered, isDay };
}

describe("bank front, boards and dark picture", () => {
  it("gives the bank front the sign BANK", () => {
    const { id } = bankBuilding();
    expect(names[id]).toBe("BANK");
  });

  it.each([12, 22])(
    "shows hours, BANK and interest boards at %d o'clock",
    (hour) => {
      const { recording, left, doorLeft, isDay } = drawBank(hour);
      const band = (top: number, bottom: number) =>
        readText(recording, { left, right: doorLeft, top, bottom }, isDay);

      expect(band(GROUND_Y - 80, GROUND_Y - 65)).toEqual("9AM-8PM");
      expect(band(GROUND_Y - 62, GROUND_Y - 47)).toEqual("BANK");
      expect(band(GROUND_Y - 42, GROUND_Y - 27)).toEqual("INTEREST");
      expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual("2% A DAY");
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
    const { recording, left, doorLeft, isDay } = drawBank(12, config);
    expect(
      readText(
        recording,
        { left, right: doorLeft, top: GROUND_Y - 27, bottom: GROUND_Y - 12 },
        isDay,
      ),
    ).toEqual(expected);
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
      const { recording, left, doorLeft, covered, isDay } = drawBank(
        hour,
        wide,
      );
      const band = (top: number, bottom: number) =>
        readText(recording, { left, right: doorLeft, top, bottom }, isDay);

      expect(band(GROUND_Y - 80, GROUND_Y - 65)).toEqual("MON-FRI 10AM-11PM");
      expect(band(GROUND_Y - 42, GROUND_Y - 27)).toEqual("INTEREST");
      expect(band(GROUND_Y - 27, GROUND_Y - 12)).toEqual("99.99% A DAY");

      expect(covered()).toEqual([]);
    },
  );

  it("shows open and closed doors and fills the picture dark while banking", () => {
    const { start, doorway } = bankBuilding();
    const doorMid = start + doorway.x + doorway.width / 2;
    const doorColour = (hour: number) =>
      doorAt(draw(doorMid - 50, {}, hour), middle + 38, hour >= 7 && hour < 20);
    expect([
      doorColour(8),
      doorColour(9),
      doorColour(19),
      doorColour(20),
    ]).toEqual(["closed", "open", "open", "closed"]);

    const dark = draw(doorMid, {
      activity: { kind: "banking", amount: 5, walk: null },
    });
    expect(dark.count()).toBe(VIEW_WIDTH * VIEW_HEIGHT);
    const colours = new Set(dark.picture().split(","));
    expect(colours.size).toBe(1);
    expect([...colours][0]).toMatch(/^#([0-2].){3}$/);
  });
});
