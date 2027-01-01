import { describe, expect, it } from "vitest";
import type { Artwork, Picture } from "../assets/artwork";
import { type GameState, startGame } from "../rules/game";
import { JAIL_X, VIEW_WIDTH } from "../rules/map";
import { runDown as runDownOf } from "../rules/survival";
import { trade } from "../rules/trades";
import { artFile, realArtwork } from "../testing/artwork";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { doorAt } from "../testing/street";
import { recordingSurface } from "../testing/surface";
import { GROUND_Y } from "./parts";
import { createStreetView, VIEW_HEIGHT } from "./street-view";
import type { Surface } from "./surface";

const CELL_W = 24;
const CELL_H = 40;
const MIDDLE = VIEW_WIDTH / 2;
const FEET_Y = 144;
const CELL_FEET_Y = GROUND_Y - 5; // jail.ts: top (GROUND_Y - 45) + HEIGHT (42) - 2 = GROUND_Y - 5
const STRIDE = 8;

type Rgba = readonly [number, number, number, number];
type Activity = GameState["character"]["activity"];

const INSIDE: Activity = {
  kind: "inside",
  elapsedMs: 500,
  durationMs: 2000,
  place: "allNightStore",
  traded: false,
  refusal: null,
};

function hex(red: number, green: number, blue: number): string {
  return `#${[red, green, blue]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

function pixelAt(picture: Picture, x: number, y: number): Rgba {
  const i = 4 * (y * picture.width + x);
  return [
    picture.data[i],
    picture.data[i + 1],
    picture.data[i + 2],
    picture.data[i + 3],
  ];
}

function expectedNight(
  rgb: readonly [number, number, number],
  nightFile: Picture,
): readonly [number, number, number] {
  for (let col = 2; col < nightFile.width; col++) {
    const [dr, dg, db] = pixelAt(nightFile, col, 0);
    if (dr === rgb[0] && dg === rgb[1] && db === rgb[2]) {
      const [nr, ng, nb] = pixelAt(nightFile, col, 1);
      return [nr, ng, nb];
    }
  }
  const [lr, lg, lb] = pixelAt(nightFile, 1, 1); // lantern
  return [
    Math.round((rgb[0] * lr) / 255),
    Math.round((rgb[1] * lg) / 255),
    Math.round((rgb[2] * lb) / 255),
  ];
}

function expectedFigure(
  bodyPng: Picture,
  hairPng: Picture,
  nightPng: Picture,
  options: {
    readonly column: number;
    readonly isShaven: boolean;
    readonly isMirrored: boolean;
    readonly lean: number;
    readonly isDay: boolean;
  },
): {
  readonly width: number;
  readonly height: number;
  readonly at: (x: number, y: number) => string | undefined;
} {
  const { column, isShaven, isMirrored, lean, isDay } = options;
  const pad = Math.abs(lean);
  const width = CELL_W + 2 * pad;
  const height = CELL_H;
  const bodyCols = bodyPng.width / CELL_W;
  const hairCols = hairPng.width / CELL_W;
  const bodyCol = bodyCols === 1 ? 0 : column;
  const hairCol = hairCols === 1 ? 0 : column;
  const hairRow = isShaven ? 1 : 0;

  const grid = new Array<string | undefined>(width * height).fill(undefined);
  for (let y = 0; y < height; y++) {
    const shift =
      Math.sign(lean) *
      Math.round((Math.abs(lean) * (height - 1 - y)) / (height - 1));
    for (let x = 0; x < CELL_W; x++) {
      const srcX = isMirrored ? CELL_W - 1 - x : x;
      const bodyPx = pixelAt(bodyPng, bodyCol * CELL_W + srcX, y);
      const hairPx = pixelAt(
        hairPng,
        hairCol * CELL_W + srcX,
        hairRow * CELL_H + y,
      );
      const chosen = hairPx[3] > 0 ? hairPx : bodyPx;
      if (chosen[3] > 0) {
        const [r, g, b] = isDay
          ? [chosen[0], chosen[1], chosen[2]]
          : expectedNight([chosen[0], chosen[1], chosen[2]], nightPng);
        grid[y * width + (x + pad + shift)] = hex(r, g, b);
      }
    }
  }
  return { width, height, at: (x, y) => grid[y * width + x] };
}

describe("character from files in the street view", () => {
  const artwork = realArtwork();
  const bodyPng = artFile("character/body");
  const hairPng = artFile("character/hair");
  const walkPng = artFile("character/walk");
  const walkHairPng = artFile("character/walk-hair");
  const nightPng = artFile("colours/night");
  const walkFrames = Math.max(
    walkPng.width / CELL_W,
    walkHairPng.width / CELL_W,
  );

  function draw(
    x: number,
    character: Partial<GameState["character"]> = {},
    time: number | Partial<GameState["time"]> = 12,
    config = testConfig,
    player: Partial<GameState["player"]> = {},
    art: Artwork = artwork,
  ) {
    const recording = recordingSurface();
    const state = startGame(config, seededRandom());
    createStreetView(recording.surface, config, art).draw({
      ...state,
      time: {
        ...state.time,
        ...(typeof time === "number" ? { hour: time } : time),
      },
      character: { ...state.character, x, ...character },
      player: { ...state.player, ...player },
      items: [],
    });
    return recording;
  }

  function expectMatchesFiles(
    x: number,
    activity: Activity,
    bodySheet: Picture,
    hairSheet: Picture,
    column: number,
    feetY: number,
    options: {
      readonly facing: "left" | "right";
      readonly isShaven: boolean;
      readonly hour: number;
      readonly lean?: number;
      readonly alcohol?: number;
      readonly playedMs?: number;
    },
  ) {
    const {
      facing,
      isShaven,
      hour,
      lean = 0,
      alcohol = 0,
      playedMs = 0,
    } = options;
    const haircutUntilDay = isShaven ? 5 : 0;
    const without = draw(
      x,
      { activity: INSIDE },
      { hour, playedMs },
      testConfig,
      { haircutUntilDay, alcohol },
    );
    const shown = draw(
      x,
      { facing, activity },
      { hour, playedMs },
      testConfig,
      { haircutUntilDay, alcohol },
    );
    const expected = expectedFigure(bodySheet, hairSheet, nightPng, {
      column,
      isShaven,
      isMirrored: facing === "left",
      lean,
      isDay: hour >= 7 && hour < 20,
    });
    const left = MIDDLE - Math.floor(expected.width / 2);
    const top = feetY - expected.height;

    for (let y = 0; y < expected.height; y++) {
      for (let px = 0; px < expected.width; px++) {
        const colour = expected.at(px, y);
        expect(shown.at(left + px, top + y), `${px},${y}`).toBe(
          colour ?? without.at(left + px, top + y),
        );
      }
    }
  }

  const cases: readonly {
    readonly name: string;
    readonly x: number;
    readonly activity: Activity;
    readonly walking: boolean;
    readonly column: number;
    readonly feetY: number;
  }[] = [
    {
      name: "standing",
      x: 1000,
      activity: { kind: "standing" },
      walking: false,
      column: 0,
      feetY: FEET_Y,
    },
    {
      name: "walking frame 0",
      x: 1000,
      activity: { kind: "walking" },
      walking: true,
      column: Math.floor(1000 / STRIDE) % walkFrames,
      feetY: FEET_Y,
    },
    {
      name: "walking frame 1",
      x: 1008,
      activity: { kind: "walking" },
      walking: true,
      column: Math.floor(1008 / STRIDE) % walkFrames,
      feetY: FEET_Y,
    },
    {
      name: "picking up halfBent (start)",
      x: 1000,
      activity: {
        kind: "pickingUp",
        elapsedMs: 0,
        durationMs: 600,
        itemId: null,
      },
      walking: false,
      column: 1,
      feetY: FEET_Y,
    },
    {
      name: "picking up bent",
      x: 1000,
      activity: {
        kind: "pickingUp",
        elapsedMs: 300,
        durationMs: 600,
        itemId: null,
      },
      walking: false,
      column: 2,
      feetY: FEET_Y,
    },
    {
      name: "picking up halfBent (end)",
      x: 1000,
      activity: {
        kind: "pickingUp",
        elapsedMs: 500,
        durationMs: 600,
        itemId: null,
      },
      walking: false,
      column: 1,
      feetY: FEET_Y,
    },
    {
      name: "entering (start)",
      x: 914,
      activity: {
        kind: "entering",
        elapsedMs: 0,
        durationMs: 1000,
        place: "allNightStore",
      },
      walking: false,
      column: 3,
      feetY: FEET_Y,
    },
    {
      name: "entering (halfway)",
      x: 914,
      activity: {
        kind: "entering",
        elapsedMs: 500,
        durationMs: 1000,
        place: "allNightStore",
      },
      walking: false,
      column: 3,
      feetY: FEET_Y - Math.round(0.5 * (FEET_Y - GROUND_Y)),
    },
    {
      name: "entering (end)",
      x: 914,
      activity: {
        kind: "entering",
        elapsedMs: 990,
        durationMs: 1000,
        place: "allNightStore",
      },
      walking: false,
      column: 3,
      feetY: FEET_Y - Math.round(0.99 * (FEET_Y - GROUND_Y)),
    },
    {
      name: "boarding",
      x: 980,
      activity: {
        kind: "boarding",
        elapsedMs: 500,
        durationMs: 1000,
        to: "West City",
      },
      walking: false,
      column: 3,
      feetY: FEET_Y - Math.round(0.5 * (FEET_Y - GROUND_Y)),
    },
    {
      name: "buying",
      x: 1160,
      activity: { kind: "buying", elapsedMs: 0, durationMs: 1000 },
      walking: false,
      column: 3,
      feetY: FEET_Y,
    },
  ];

  it.each(cases)(
    "draws $name matching the files in both directions, with and without a haircut, by day and at night",
    ({ x, activity, walking, column, feetY }) => {
      const bodySheet = walking ? walkPng : bodyPng;
      const hairSheet = walking ? walkHairPng : hairPng;
      for (const facing of ["right", "left"] as const) {
        for (const isShaven of [false, true]) {
          for (const hour of [12, 22]) {
            expectMatchesFiles(
              x,
              activity,
              bodySheet,
              hairSheet,
              column,
              feetY,
              {
                facing,
                isShaven,
                hour,
              },
            );
          }
        }
      }
    },
  );

  it("draws no character while inside", () => {
    const inside = draw(914, { activity: INSIDE });
    expect(inside.count()).toBe(VIEW_WIDTH * VIEW_HEIGHT);
    const standing = draw(914, { activity: { kind: "standing" } });
    expect(inside.picture()).not.toBe(standing.picture());
    // The door that it has gone through is seen where it stood.
    expect(doorAt(inside, MIDDLE - 12)).toBe("open");
  });

  it("keeps a composed figure while it is seen and forgets it afterwards", () => {
    const drawn: Picture[] = [];
    const surface: Surface = {
      draw: (picture) => drawn.push(picture),
    };
    const state = { ...startGame(testConfig, seededRandom()), items: [] };
    const view = createStreetView(surface, testConfig, artwork);
    const see = (activity: Activity) => {
      drawn.length = 0;
      view.draw({
        ...state,
        character: { ...state.character, x: 1000, activity },
      });
      return [...drawn];
    };
    const standing: Activity = { kind: "standing" };
    // The character is drawn last, because there is nobody else.
    const first = see(standing).at(-1);
    expect(first).toBeDefined();
    expect(see(standing).at(-1)).toBe(first);
    expect(see(INSIDE)).not.toContain(first);
    see(INSIDE);
    const again = see(standing).at(-1);
    expect(again).not.toBe(first);
    expect(again).toEqual(first);
  });

  it("plays all three frames of a 3-column walking test sheet", () => {
    const frameColours: readonly [number, number, number][] = [
      [250, 10, 10],
      [10, 250, 10],
      [10, 10, 250],
    ];
    const makeFrame = (rgb: readonly [number, number, number]): Picture => {
      const data = new Uint8ClampedArray(CELL_W * CELL_H * 4);
      // One opaque pixel at the bottom middle.
      const i = 4 * ((CELL_H - 1) * CELL_W + 12);
      data.set([rgb[0], rgb[1], rgb[2], 255], i);
      return { width: CELL_W, height: CELL_H, data };
    };
    const emptyHair: Picture = {
      width: CELL_W,
      height: CELL_H,
      data: new Uint8ClampedArray(CELL_W * CELL_H * 4),
    };
    const frames = frameColours.map(makeFrame);
    const custom: Artwork = {
      count(sheet, what) {
        if (sheet === "character/walk") {
          return what === "columns" ? 3 : 1;
        }
        if (sheet === "character/walk-hair") {
          return what === "columns" ? 1 : 2;
        }
        return artwork.count(sheet, what);
      },
      clip(sheet, row, column) {
        if (sheet === "character/walk") {
          return frames[typeof column === "number" ? column : 0];
        }
        if (sheet === "character/walk-hair") {
          return emptyHair;
        }
        return artwork.clip(sheet, row, column);
      },
    };

    // 960 / 8 is a multiple of 3.
    const seen = [960, 968, 976, 984].map((x) =>
      draw(x, { activity: { kind: "walking" } }, 12, testConfig, {}, custom).at(
        MIDDLE,
        FEET_Y - 1,
      ),
    );
    expect(seen).toEqual([
      hex(...frameColours[0]),
      hex(...frameColours[1]),
      hex(...frameColours[2]),
      hex(...frameColours[0]),
    ]);
  });

  it.each([12, 22])(
    "draws the jailed character behind the bars of the cell at %d o'clock",
    (hour) => {
      const jailed: Activity = {
        kind: "jailed",
        elapsedMs: 0,
        durationMs: 5000,
      };
      const empty = draw(JAIL_X, { activity: INSIDE }, hour);
      const unkempt = draw(
        JAIL_X,
        { facing: "right", activity: jailed },
        hour,
        testConfig,
        { haircutUntilDay: 0 },
      );
      const shaven = draw(
        JAIL_X,
        { facing: "right", activity: jailed },
        hour,
        testConfig,
        { haircutUntilDay: 5 },
      );

      // Nothing drawn on the pavement.
      for (let y = GROUND_Y; y < VIEW_HEIGHT; y++) {
        for (let x = 0; x < VIEW_WIDTH; x++) {
          expect(unkempt.at(x, y)).toBe(empty.at(x, y));
        }
      }

      // Every opaque pixel of stand matches, except on uninterrupted vertical bar columns.
      const expected = expectedFigure(bodyPng, hairPng, nightPng, {
        column: 0,
        isShaven: false,
        isMirrored: false,
        lean: 0,
        isDay: hour >= 7 && hour < 20,
      });
      const left = MIDDLE - Math.floor(expected.width / 2);
      const top = CELL_FEET_Y - expected.height;
      let matched = 0;
      let barred = 0;
      for (let y = 0; y < expected.height; y++) {
        for (let px = 0; px < expected.width; px++) {
          const colour = expected.at(px, y);
          if (!colour) {
            continue;
          }
          const actual = unkempt.at(left + px, top + y);
          if (actual === colour) {
            matched++;
          } else {
            expect(actual).toBe(empty.at(left + px, top + y));
            barred++;
          }
        }
      }
      expect(matched).toBeGreaterThan(0);
      expect(barred).toBeGreaterThan(0);
      expect(shaven.picture()).not.toBe(unkempt.picture());
    },
  );

  describe("a drunk character", () => {
    const LEVEL = testConfig.drunk.aboveAlcohol;

    const drunkCases = [
      {
        name: "standing",
        x: 1104,
        activity: { kind: "standing" } as Activity,
        walking: false,
        column: 0,
        far: 2,
      },
      {
        name: "walking",
        x: 1104,
        activity: { kind: "walking" } as Activity,
        walking: true,
        column: Math.floor(1104 / STRIDE) % walkFrames,
        far: 4,
      },
      {
        name: "beginning to bend",
        x: 1104,
        activity: {
          kind: "pickingUp",
          elapsedMs: 0,
          durationMs: 600,
          itemId: null,
        } as Activity,
        walking: false,
        column: 1,
        far: 2,
      },
      {
        name: "picking up",
        x: 1104,
        activity: {
          kind: "pickingUp",
          elapsedMs: 300,
          durationMs: 600,
          itemId: null,
        } as Activity,
        walking: false,
        column: 2,
        far: 2,
      },
      {
        name: "entering",
        x: 914,
        activity: {
          kind: "entering",
          elapsedMs: 0,
          durationMs: 1000,
          place: "allNightStore",
        } as Activity,
        walking: false,
        column: 3,
        far: 2,
      },
      {
        name: "boarding",
        x: 980,
        activity: {
          kind: "boarding",
          elapsedMs: 0,
          durationMs: 1000,
          to: "West City",
        } as Activity,
        walking: false,
        column: 3,
        far: 2,
      },
      {
        name: "buying",
        x: 1160,
        activity: {
          kind: "buying",
          elapsedMs: 0,
          durationMs: 1000,
        } as Activity,
        walking: false,
        column: 3,
        far: 2,
      },
    ] as const;

    it.each(drunkCases)(
      "leans to both sides while $name, in both directions, with and without a haircut, by day and at night",
      ({ x, activity, walking, column, far }) => {
        const bodySheet = walking ? walkPng : bodyPng;
        const hairSheet = walking ? walkHairPng : hairPng;
        const looks = (["right", "left"] as const).flatMap((facing) =>
          [false, true].flatMap((isShaven) =>
            [12, 22].map((hour) => ({ facing, isShaven, hour })),
          ),
        );
        for (const { facing, isShaven, hour } of looks) {
          // Sober at LEVEL does not lean.
          expectMatchesFiles(
            x,
            activity,
            bodySheet,
            hairSheet,
            column,
            FEET_Y,
            {
              facing,
              isShaven,
              hour,
              lean: 0,
              alcohol: LEVEL,
              playedMs: 0,
            },
          );
          // Drunk leans +far at 0 and 390 ms, -far at 400 and 790 ms, +far at 800 ms.
          for (const [playedMs, lean] of [
            [0, far],
            [390, far],
            [400, -far],
            [790, -far],
            [800, far],
          ] as const) {
            expectMatchesFiles(
              x,
              activity,
              bodySheet,
              hairSheet,
              column,
              FEET_Y,
              {
                facing,
                isShaven,
                hour,
                lean,
                alcohol: LEVEL + 1,
                playedMs,
              },
            );
          }
        }
      },
    );

    it("is not disturbed by a full hour", () => {
      const at = (time: Partial<GameState["time"]>) =>
        draw(1104, { activity: { kind: "standing" } }, time, testConfig, {
          alcohol: LEVEL + 1,
        }).picture();
      const before = at({ hour: 12, elapsedMs: 9590, playedMs: 10_390 });
      expect(at({ hour: 13, elapsedMs: 0, playedMs: 10_390 })).toBe(before);
      expect(at({ hour: 13, elapsedMs: 0, playedMs: 10_400 })).not.toBe(before);
    });

    it("leans after a drink until it has worn off", () => {
      const runDown = {
        fullFoodHours: 1000,
        fullRestHours: 1000,
        fullAlcoholHours: 100,
      };
      const config = { ...testConfig, runDown, drunk: { aboveAlcohol: 20 } };
      const { player, ...others } = startGame(config, seededRandom());
      const before = { ...player, moneyCents: 1000, alcohol: 0 };
      const drunk = trade("bar", { ...others, player: before }, config);
      const [nearly, sober] = [29.9, 30].map((hours) =>
        runDownOf(drunk ?? before, hours, config),
      );
      const picture = (who: typeof player) =>
        draw(1104, {}, 12, config, who).picture();
      expect(picture(drunk ?? before)).not.toBe(picture(before));
      expect(picture(nearly)).toBe(picture(drunk ?? before));
      expect(picture(sober)).toBe(picture(before));
    });
  });
});
