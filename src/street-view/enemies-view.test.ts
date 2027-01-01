import { describe, expect, it } from "vitest";
import type { Picture } from "../assets/artwork";
import { cities } from "../rules/cities";
import type { Enemy, EnemyKind } from "../rules/enemies";
import { type GameState, startGame } from "../rules/game";
import { JAIL_X, LINE_LENGTH, VIEW_WIDTH } from "../rules/map";
import { artFile, realArtwork } from "../testing/artwork";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { recordingSurface } from "../testing/surface";
import { drawText } from "./font";
import { fronts } from "./fronts";
import { daytime, night } from "./palette";
import { GROUND_Y } from "./parts";
import { createStreetView, VIEW_HEIGHT } from "./street-view";

const CELL_W = 24;
const CELL_H = 40;
const FEET_Y = 144;
const STRIDE = 8;
/** From the feet to the upper edge of the board of the tax collector, and its height. */
const BOARD_TOP = 51;
const BOARD_HEIGHT = 14;
const MIDDLE = VIEW_WIDTH / 2;

const ENEMY_FILES: Readonly<Record<EnemyKind, string>> = {
  robber: "enemies/robber",
  police: "enemies/police",
  taxCollector: "enemies/tax-collector",
};

const HIDDEN: GameState["character"]["activity"] = {
  kind: "inside",
  elapsedMs: 0,
  durationMs: 1000,
  place: "allNightStore",
  traded: false,
};

type Rgba = readonly [number, number, number, number];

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

interface DiffPixel {
  readonly x: number;
  readonly y: number;
  readonly colour: string;
}

function diff(
  base: ReturnType<typeof recordingSurface>,
  changed: ReturnType<typeof recordingSurface>,
): DiffPixel[] {
  const pixels: DiffPixel[] = [];
  for (let y = 0; y < VIEW_HEIGHT; y++) {
    for (let x = 0; x < VIEW_WIDTH; x++) {
      const colour = changed.at(x, y);
      const behind = base.at(x, y);
      if (colour && behind && colour !== behind) {
        pixels.push({ x, y, colour });
      }
    }
  }
  return pixels;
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

const KINDS: readonly EnemyKind[] = ["robber", "police", "taxCollector"];
const TIMES = [
  { name: "daytime", hour: 12, palette: daytime, isDay: true },
  { name: "night", hour: 22, palette: night, isDay: false },
] as const;

describe("enemies in the street view", () => {
  const artwork = realArtwork();
  const nightPng = artFile("colours/night");
  const enemyPngs: Readonly<Record<EnemyKind, Picture>> = {
    robber: artFile(ENEMY_FILES.robber),
    police: artFile(ENEMY_FILES.police),
    taxCollector: artFile(ENEMY_FILES.taxCollector),
  };

  function draw(
    x: number,
    {
      character = {} as Partial<GameState["character"]>,
      enemies = [] as readonly Enemy[],
      hour = 12,
      player = {} as Partial<GameState["player"]>,
    } = {},
  ) {
    const recording = recordingSurface();
    const state = startGame(testConfig, seededRandom());
    createStreetView(recording.surface, testConfig, artwork).draw({
      ...state,
      time: { ...state.time, hour },
      character: { ...state.character, x, ...character },
      player: { ...state.player, ...player },
      enemies,
      items: [],
    });
    return recording;
  }

  it.each(KINDS)(
    "draws %s matching its PNG file in both directions, walking positions, by day and at night",
    (kind) => {
      const png = enemyPngs[kind];
      const frames = png.width / CELL_W;
      for (const { hour, isDay } of TIMES) {
        const base = draw(1000, { character: { activity: HIDDEN }, hour });
        for (const facing of ["right", "left"] as const) {
          for (const dx of [40, 48]) {
            const enemyX = 1000 + dx;
            const shown = draw(1000, {
              character: { activity: HIDDEN },
              hour,
              enemies: [
                { kind, x: enemyX, facing, mode: "chasing", chasedMs: 0 },
              ],
            });
            const frame = Math.floor(enemyX / STRIDE) % frames;
            const left = MIDDLE + dx - Math.floor(CELL_W / 2);
            const top = FEET_Y - CELL_H;

            // The board covers the uppermost rows of the tax collector.
            const firstRow =
              kind === "taxCollector" ? CELL_H - BOARD_TOP + BOARD_HEIGHT : 0;
            for (let y = firstRow; y < CELL_H; y++) {
              for (let px = 0; px < CELL_W; px++) {
                const srcX = facing === "left" ? CELL_W - 1 - px : px;
                const [r, g, b, a] = pixelAt(png, frame * CELL_W + srcX, y);
                if (a === 0) {
                  expect(shown.at(left + px, top + y)).toBe(
                    base.at(left + px, top + y),
                  );
                } else {
                  const [er, eg, eb] = isDay
                    ? [r, g, b]
                    : expectedNight([r, g, b], nightPng);
                  expect(shown.at(left + px, top + y)).toBe(hex(er, eg, eb));
                }
              }
            }
          }
        }
      }
    },
  );

  it.each(KINDS)(
    "draws %s across the end of the line and not out of sight",
    (kind) => {
      const base = draw(1000, { character: { activity: HIDDEN } });
      const far = draw(1000, {
        character: { activity: HIDDEN },
        enemies: [
          { kind, x: 1300, facing: "right", mode: "chasing", chasedMs: 0 },
        ],
      });
      expect(diff(base, far)).toEqual([]);

      const baseEnd = draw(LINE_LENGTH - 20, {
        character: { activity: HIDDEN },
      });
      const shownEnd = draw(LINE_LENGTH - 20, {
        character: { activity: HIDDEN },
        enemies: [
          { kind, x: 30, facing: "right", mode: "chasing", chasedMs: 0 },
        ],
      });
      const endPixels = diff(baseEnd, shownEnd);
      expect(endPixels.length).toBeGreaterThan(50);
      // The board is a little wider than the cell.
      for (const { x } of endPixels) {
        expect(Math.abs(x + 0.5 - (MIDDLE + 50))).toBeLessThan(CELL_W / 2 + 2);
      }
    },
  );

  it.each(TIMES)(
    "tells the three enemies apart from each other and from the character in $name, and mirrors facing",
    ({ hour }) => {
      const base = draw(1600, { character: { activity: HIDDEN }, hour });
      const signature = (pixels: readonly DiffPixel[], centerX: number) =>
        pixels
          .map(({ x, y, colour }) => `${x - centerX},${y},${colour}`)
          .sort()
          .join("|");

      const characterSig = signature(
        diff(base, draw(1600, { character: { facing: "right" }, hour })),
        MIDDLE,
      );
      const enemySigs = KINDS.map((kind) => {
        const rightPixels = diff(
          base,
          draw(1600, {
            character: { activity: HIDDEN },
            hour,
            enemies: [
              { kind, x: 1600, facing: "right", mode: "chasing", chasedMs: 0 },
            ],
          }),
        );
        const leftPixels = diff(
          base,
          draw(1600, {
            character: { activity: HIDDEN },
            hour,
            enemies: [
              { kind, x: 1600, facing: "left", mode: "chasing", chasedMs: 0 },
            ],
          }),
        );
        expect(signature(leftPixels, MIDDLE), kind).not.toBe(
          signature(rightPixels, MIDDLE),
        );
        return signature(rightPixels, MIDDLE);
      });

      expect(new Set([characterSig, ...enemySigs]).size).toBe(4);
    },
  );

  it.each(TIMES)(
    "writes TAX above the tax collector in $name",
    ({ hour, palette }) => {
      const base = draw(1000, { character: { activity: HIDDEN }, hour });
      const shown = draw(1000, {
        character: { activity: HIDDEN },
        hour,
        enemies: [
          {
            kind: "taxCollector",
            x: 1000,
            facing: "left",
            mode: "chasing",
            chasedMs: 0,
          },
        ],
      });
      const letters = diff(base, shown)
        .filter(({ colour }) => colour === palette.signText)
        .map(({ x, y }) => [x, y] as const);
      expect(shape(letters)).toEqual(shapeOfText("TAX"));
      const top = Math.min(...diff(base, shown).map(({ y }) => y));
      expect(top).toBe(FEET_Y - BOARD_TOP);
    },
  );

  it("draws enemies in front of the character", () => {
    const base = draw(1000, { character: { activity: HIDDEN } });
    const enemyOnly = draw(1000, {
      character: { activity: HIDDEN },
      enemies: [
        {
          kind: "robber",
          x: 1000,
          facing: "right",
          mode: "chasing",
          chasedMs: 0,
        },
      ],
    });
    const both = draw(1000, {
      character: { facing: "right", activity: { kind: "standing" } },
      enemies: [
        {
          kind: "robber",
          x: 1000,
          facing: "right",
          mode: "chasing",
          chasedMs: 0,
        },
      ],
    });
    const enemyPixels = diff(base, enemyOnly);
    expect(enemyPixels.length).toBeGreaterThan(50);
    for (const { x, y, colour } of enemyPixels) {
      expect(both.at(x, y), `${x},${y}`).toBe(colour);
    }
  });
});

describe("the jail and the cell", () => {
  const artwork = realArtwork();
  const [south] = cities;
  const jail = south.buildings.find(({ id }) => id === "jail");

  function draw(
    x: number,
    {
      character = {} as Partial<GameState["character"]>,
      hour = 12,
      player = {} as Partial<GameState["player"]>,
    } = {},
  ) {
    const recording = recordingSurface();
    const state = startGame(testConfig, seededRandom());
    createStreetView(recording.surface, testConfig, artwork).draw({
      ...state,
      time: { ...state.time, hour },
      character: { ...state.character, x, ...character },
      player: { ...state.player, ...player },
      items: [],
    });
    return recording;
  }

  it("gives the jail the sign CITY JAIL and a closed door", () => {
    expect(jail).toBeDefined();
    if (!jail) {
      throw new Error("jail missing");
    }
    expect(fronts.jail.sign).toBe("CITY JAIL");

    for (const { hour, palette } of TIMES) {
      const recording = draw(jail.x + jail.width / 2, {
        character: { activity: HIDDEN },
        hour,
      });
      const left = MIDDLE - jail.width / 2;
      const right = MIDDLE + jail.width / 2;
      const textPixels: [number, number][] = [];
      for (let y = 0; y < GROUND_Y; y++) {
        for (let x = left; x < right; x++) {
          if (recording.at(x, y) === palette.signText) {
            textPixels.push([x, y]);
          }
        }
      }
      expect(shape(textPixels)).toEqual(shapeOfText("CITY JAIL"));

      const doorX = Math.round(left + jail.width - 38 + 12);
      expect(recording.at(doorX, GROUND_Y - 30)).toBe(palette.door);
    }
  });

  it.each(TIMES)(
    "draws the jailed character only in the cell behind its bars in $name",
    ({ hour }) => {
      const empty = draw(JAIL_X, { character: { activity: HIDDEN }, hour });
      const occupied = draw(JAIL_X, {
        character: {
          facing: "right",
          activity: { kind: "jailed", elapsedMs: 0, durationMs: 5000 },
        },
        hour,
      });
      const jailedPixels = diff(empty, occupied);
      expect(jailedPixels.length).toBeGreaterThan(50);

      // Nothing drawn on the pavement while jailed.
      expect(jailedPixels.filter(({ y }) => y >= GROUND_Y)).toEqual([]);

      // Character appears centred around JAIL_X inside the cell.
      const xs = jailedPixels.map(({ x }) => x);
      const ys = jailedPixels.map(({ y }) => y);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      expect(minX).toBeGreaterThanOrEqual(MIDDLE - CELL_W / 2);
      expect(maxX).toBeLessThan(MIDDLE + CELL_W / 2);

      // Vertical bars stand in front of the character, keeping their colour across its torso.
      const midY = Math.floor((minY + maxY) / 2);
      const barColumns: number[] = [];
      for (let x = minX + 1; x < maxX; x++) {
        let uninterruptedBar = true;
        for (let y = midY - 6; y <= midY + 6; y++) {
          if (occupied.at(x, y) !== empty.at(x, y)) {
            uninterruptedBar = false;
            break;
          }
        }
        if (uninterruptedBar) {
          barColumns.push(x);
        }
      }
      expect(barColumns.length).toBeGreaterThan(0);

      // Haircut is reflected while jailed (drawn like standing).
      const shaven = draw(JAIL_X, {
        character: {
          facing: "right",
          activity: { kind: "jailed", elapsedMs: 0, durationMs: 5000 },
        },
        hour,
        player: { haircutUntilDay: 5 },
      });
      expect(shaven.picture()).not.toBe(occupied.picture());
    },
  );
});
