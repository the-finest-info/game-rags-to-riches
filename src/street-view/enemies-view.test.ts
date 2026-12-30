import { describe, expect, it } from "vitest";
import { cities } from "../rules/cities";
import type { Enemy, EnemyKind } from "../rules/enemies";
import { type GameState, startGame } from "../rules/game";
import { JAIL_X, LINE_LENGTH, VIEW_WIDTH } from "../rules/map";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { drawText } from "./font";
import { fronts } from "./fronts";
import { daytime, night, type Palette } from "./palette";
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
    picture: () => pixels.join(),
  };
}

function draw(
  x: number,
  {
    character = {} as Partial<GameState["character"]>,
    enemies = [] as readonly Enemy[],
    hour = 12,
    player = {} as Partial<GameState["player"]>,
  } = {},
) {
  const recording = recordingCanvas();
  const state = startGame(testConfig, seededRandom());
  createStreetView(recording.canvas, testConfig).draw({
    ...state,
    time: { ...state.time, hour },
    character: { ...state.character, x, ...character },
    player: { ...state.player, ...player },
    enemies,
  });
  return recording;
}

const hidden: GameState["character"]["activity"] = {
  kind: "inside",
  elapsedMs: 0,
  durationMs: 1000,
  place: "allNightStore",
  traded: false,
};

interface DiffPixel {
  readonly x: number;
  readonly y: number;
  readonly colour: string;
  readonly behind: string;
}

function diff(
  base: ReturnType<typeof draw>,
  changed: ReturnType<typeof draw>,
): DiffPixel[] {
  const pixels: DiffPixel[] = [];
  for (let y = 0; y < VIEW_HEIGHT; y++) {
    for (let x = 0; x < VIEW_WIDTH; x++) {
      const colour = changed.at(x, y);
      const behind = base.at(x, y);
      if (colour && behind && colour !== behind) {
        pixels.push({ x, y, colour, behind });
      }
    }
  }
  return pixels;
}

/** Contrast of two colours after WCAG, from 1 to 21. */
function contrast(one: string, other: string): number {
  const luminance = (colour: string) => {
    const [red, green, blue] = [1, 3, 5].map((start) => {
      const value = parseInt(colour.slice(start, start + 2), 16) / 255;
      return value <= 0.04045
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [dark, bright] = [luminance(one), luminance(other)].sort(
    (a, b) => a - b,
  );
  return (bright + 0.05) / (dark + 0.05);
}

function paletteColours({ walls, ...rest }: Palette): Set<string> {
  return new Set([
    ...Object.values(rest),
    ...Object.values(walls).flatMap(({ wall, trim }) => [wall, trim]),
  ]);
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

const kinds: readonly EnemyKind[] = ["robber", "police", "taxCollector"];
const palettes = [
  { name: "daytime", hour: 12, palette: daytime },
  { name: "night", hour: 22, palette: night },
] as const;

describe("enemies in the street view", () => {
  it.each(kinds)(
    "draws %s on the pavement at its position, across the end of the line, and not out of sight",
    (kind) => {
      const base = draw(1000, { character: { activity: hidden } });
      const shown = draw(1000, {
        character: { activity: hidden },
        enemies: [
          { kind, x: 1050.4, facing: "right", mode: "chasing", chasedMs: 0 },
        ],
      });
      const pixels = diff(base, shown);
      expect(pixels.length).toBeGreaterThan(50);

      const xs = pixels.map(({ x }) => x);
      const ys = pixels.map(({ y }) => y);
      expect(Math.min(...xs)).toBeGreaterThan(middle + 50 - 20);
      expect(Math.max(...xs)).toBeLessThan(middle + 50 + 20);
      expect(Math.min(...ys)).toBeLessThan(GROUND_Y);
      expect(Math.max(...ys)).toBeGreaterThanOrEqual(GROUND_Y + 15);
      expect(Math.max(...ys)).toBeLessThanOrEqual(144);

      // Across the end of the line.
      const baseEnd = draw(LINE_LENGTH - 20, {
        character: { activity: hidden },
      });
      const shownEnd = draw(LINE_LENGTH - 20, {
        character: { activity: hidden },
        enemies: [
          { kind, x: 30, facing: "right", mode: "chasing", chasedMs: 0 },
        ],
      });
      const endPixels = diff(baseEnd, shownEnd);
      expect(endPixels.length).toBeGreaterThan(50);
      const endCenter =
        (Math.min(...endPixels.map(({ x }) => x)) +
          Math.max(...endPixels.map(({ x }) => x))) /
        2;
      expect(Math.abs(endCenter - (middle + 50))).toBeLessThan(4);

      // Out of sight is not drawn.
      const far = draw(1000, {
        character: { activity: hidden },
        enemies: [
          { kind, x: 1300, facing: "right", mode: "chasing", chasedMs: 0 },
        ],
      });
      expect(diff(base, far)).toEqual([]);
    },
  );

  it.each(palettes)(
    "tells the three enemies apart from each other and from the character in $name, and mirrors facing",
    ({ hour, palette }) => {
      const base = draw(1600, { character: { activity: hidden }, hour });
      const signature = (pixels: readonly DiffPixel[], centerX: number) =>
        pixels
          .map(({ x, y, colour }) => `${x - centerX},${y},${colour}`)
          .sort()
          .join("|");

      const characterSig = signature(
        diff(base, draw(1600, { character: { facing: "right" }, hour })),
        middle,
      );
      const enemySigs = kinds.map((kind) => {
        const rightPixels = diff(
          base,
          draw(1600, {
            character: { activity: hidden },
            hour,
            enemies: [
              { kind, x: 1600, facing: "right", mode: "chasing", chasedMs: 0 },
            ],
          }),
        );
        const leftPixels = diff(
          base,
          draw(1600, {
            character: { activity: hidden },
            hour,
            enemies: [
              { kind, x: 1600, facing: "left", mode: "chasing", chasedMs: 0 },
            ],
          }),
        );
        expect(signature(leftPixels, middle), kind).not.toBe(
          signature(rightPixels, middle),
        );
        return signature(rightPixels, middle);
      });

      expect(new Set([characterSig, ...enemySigs]).size).toBe(4);

      // Uses only colours from the active palette.
      const allowed = paletteColours(palette);
      for (const kind of kinds) {
        const used = new Set(
          draw(1600, {
            hour,
            enemies: [
              { kind, x: 1640, facing: "left", mode: "chasing", chasedMs: 0 },
            ],
          })
            .picture()
            .split(","),
        );
        expect(
          [...used].filter((colour) => !allowed.has(colour)),
          kind,
        ).toEqual([]);
      }
    },
  );

  it.each(kinds)("steps with two positions of the legs: %s", (kind) => {
    const legShapes = new Set<string>();
    for (let dx = 0; dx < 16; dx++) {
      const enemyX = 1040 + dx;
      const base = draw(1000, { character: { activity: hidden } });
      const shown = draw(1000, {
        character: { activity: hidden },
        enemies: [
          { kind, x: enemyX, facing: "right", mode: "chasing", chasedMs: 0 },
        ],
      });
      const legs = diff(base, shown)
        .filter(({ y }) => y >= GROUND_Y + 10)
        .map(({ x, y }) => `${x - (middle + 40 + dx)},${y}`)
        .sort()
        .join(" ");
      expect(legs.length).toBeGreaterThan(0);
      legShapes.add(legs);
    }
    expect(legShapes.size).toBe(2);
  });

  it.each(palettes)("writes TAX above the tax collector in $name", (time) => {
    const { hour, palette } = time;
    const base = draw(1000, { character: { activity: hidden }, hour });
    const shown = draw(1000, {
      character: { activity: hidden },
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
  });

  it("draws enemies in front of the character", () => {
    const base = draw(1000, { character: { activity: hidden } });
    const enemyOnly = draw(1000, {
      character: { activity: hidden },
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

  it.each(palettes.flatMap((time) => kinds.map((kind) => ({ ...time, kind }))))(
    "makes $kind stand out from walls and pavement in $name",
    ({ hour, palette, kind }) => {
      // Sample against both a light wall (clinic) and a dark wall (danceHall).
      const base = draw(1600, { character: { activity: hidden }, hour });
      const shown = draw(1600, {
        character: { activity: hidden },
        hour,
        enemies: [
          { kind, x: 1600, facing: "right", mode: "chasing", chasedMs: 0 },
        ],
      });
      const pixels = diff(base, shown);
      const upperColours = new Set(
        pixels.filter(({ y }) => y < GROUND_Y).map(({ colour }) => colour),
      );
      const lowerColours = new Set(
        pixels.filter(({ y }) => y >= GROUND_Y).map(({ colour }) => colour),
      );

      for (const wallId of ["clinic", "danceHall", "jail"] as const) {
        const wall = palette.walls[wallId].wall;
        const bestWall = Math.max(
          ...[...upperColours].map((colour) => contrast(colour, wall)),
        );
        expect(bestWall, `${kind} on ${wallId}`).toBeGreaterThan(3);
      }

      const bestPavement = Math.max(
        ...[...lowerColours].map((colour) =>
          contrast(colour, palette.pavement),
        ),
      );
      expect(bestPavement, `${kind} on pavement`).toBeGreaterThan(3);
    },
  );
});

describe("the jail and the cell", () => {
  const [south] = cities;
  const jail = south.buildings.find(({ id }) => id === "jail");

  it("gives the jail the sign CITY JAIL and a closed door", () => {
    expect(jail).toBeDefined();
    if (!jail) {
      throw new Error("jail missing");
    }
    expect(fronts.jail.sign).toBe("CITY JAIL");

    for (const { hour, palette } of palettes) {
      const recording = draw(jail.x + jail.width / 2, {
        character: { activity: hidden },
        hour,
      });
      const left = middle - jail.width / 2;
      const right = middle + jail.width / 2;
      const textPixels: [number, number][] = [];
      for (let y = 0; y < GROUND_Y; y++) {
        for (let x = left; x < right; x++) {
          if (recording.at(x, y) === palette.signText) {
            textPixels.push([x, y]);
          }
        }
      }
      expect(shape(textPixels)).toEqual(shapeOfText("CITY JAIL"));

      // Closed door on the right side of the front.
      const doorX = Math.round(left + jail.width - 38 + 12);
      expect(recording.at(doorX, GROUND_Y - 30)).toBe(palette.door);
    }
  });

  it.each(palettes)(
    "draws the jailed character only in the cell behind its bars in $name",
    ({ hour, palette }) => {
      const empty = draw(JAIL_X, { character: { activity: hidden }, hour });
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
      expect(Math.abs((minX + maxX) / 2 - middle)).toBeLessThan(4);
      expect(maxY - minY).toBeGreaterThanOrEqual(30);
      expect(jailedPixels.some(({ colour }) => colour === palette.coat)).toBe(
        true,
      );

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

      // Uses only colours of the active palette.
      const allowed = paletteColours(palette);
      const used = new Set(occupied.picture().split(","));
      expect([...used].filter((colour) => !allowed.has(colour))).toEqual([]);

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
