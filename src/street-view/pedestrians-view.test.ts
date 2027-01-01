import { describe, expect, it } from "vitest";
import type { CityName } from "../rules/cities";
import type { Enemy, EnemyKind } from "../rules/enemies";
import { type GameState, startGame } from "../rules/game";
import type { Item } from "../rules/items";
import { JAIL_X, LINE_LENGTH, VIEW_WIDTH } from "../rules/map";
import {
  type Appearance,
  DEPTHS,
  type Look,
  type Pedestrian,
} from "../rules/pedestrians";
import { realArtwork } from "../testing/artwork";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { recordingSurface } from "../testing/surface";
import { drawCharacter } from "./character";
import { drawEnemy } from "./enemies";
import { createFigures, type Stage } from "./figure";
import { daytime, LANTERN, night } from "./palette";
import { drawPedestrian } from "./pedestrians";
import {
  clothes,
  eveningClothes,
  hairs,
  loudClothes,
  skins,
} from "./people-colours";
import type { Fill } from "./sprite";
import { createStreetView, VIEW_HEIGHT } from "./street-view";
import type { Surface } from "./surface";

const middle = VIEW_WIDTH / 2;
const FEET_Y = 144;
/** The main colours of the enemies in TS-3.2, which no clothes may come near. */
const ROBBER = "#1c1b20";
const UNIFORM = "#2f4fa3";
const UNIFORM_SHADE = "#1f3673";

function makeFill() {
  const pixels = new Map<string, string>();
  const fill: Fill = (colour, x, y, width, height) => {
    for (const value of [x, y, width, height]) {
      expect(Number.isInteger(value)).toBe(true);
    }
    for (let py = y; py < y + height; py++) {
      for (let px = x; px < x + width; px++) {
        pixels.set(`${px},${py}`, colour);
      }
    }
  };
  return { fill, pixels };
}

function signatureOf(pixels: ReadonlyMap<string, string>): string {
  return [...pixels.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([pos, colour]) => `${pos}=${colour}`)
    .join("|");
}

function draw(
  x: number,
  {
    character = {} as Partial<GameState["character"]>,
    enemies = [] as readonly Enemy[],
    pedestrians = [] as readonly Pedestrian[],
    items = [] as readonly Item[],
    hour = 12,
  } = {},
) {
  const recording = recordingSurface();
  const state = startGame(testConfig, seededRandom());
  createStreetView(recording.surface, testConfig, realArtwork()).draw({
    ...state,
    time: { ...state.time, hour },
    character: { ...state.character, x, ...character },
    items,
    enemies,
    pedestrians,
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
}

function diff(
  base: ReturnType<typeof draw>,
  changed: ReturnType<typeof draw>,
): DiffPixel[] {
  const result: DiffPixel[] = [];
  for (let y = 0; y < VIEW_HEIGHT; y++) {
    for (let x = 0; x < VIEW_WIDTH; x++) {
      const colour = changed.at(x, y);
      if (colour && colour !== base.at(x, y)) {
        result.push({ x, y, colour });
      }
    }
  }
  return result;
}

function toMap(pixels: readonly DiffPixel[]): Map<string, string> {
  return new Map(pixels.map(({ x, y, colour }) => [`${x},${y}`, colour]));
}

/** Asserts that front covers back on all overlapping pixels with different colours. */
function expectCovers(
  base: ReturnType<typeof draw>,
  backOnly: ReturnType<typeof draw>,
  frontOnly: ReturnType<typeof draw>,
  both: ReturnType<typeof draw>,
  label: string,
) {
  const backMap = toMap(diff(base, backOnly));
  const frontPixels = diff(base, frontOnly);
  const overlap = frontPixels.filter(({ x, y, colour }) => {
    const backColour = backMap.get(`${x},${y}`);
    return backColour !== undefined && backColour !== colour;
  });
  expect(overlap.length, `${label} overlap`).toBeGreaterThan(10);
  for (const { x, y, colour } of overlap) {
    expect(both.at(x, y), `${label} at ${x},${y}`).toBe(colour);
  }
}

function makeLook(overrides: Partial<Look> = {}): Look {
  return {
    appearance: "casual",
    city: "South City",
    sex: "woman",
    isLongHaired: false,
    isBearded: false,
    hasHelmet: false,
    skin: 0.5,
    hair: 0.5,
    top: 0.5,
    bottom: 0.5,
    ...overrides,
  };
}

function makePedestrian(
  x: number,
  overrides: Partial<Omit<Pedestrian, "x">> = {},
): Pedestrian {
  return {
    x,
    facing: "right",
    speedPixelsPerSecond: 50,
    depth: -6,
    tallerPixels: 0,
    look: makeLook(),
    ...overrides,
  };
}

function rgb(hex: string): readonly [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function colourDistance(a: string, b: string): number {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

describe("drawing order in the street view", () => {
  const pedA = (depth: number, tallerPixels = 0) =>
    makePedestrian(1000, {
      depth,
      tallerPixels,
      look: makeLook({
        appearance: "casual",
        skin: 0,
        hair: 0,
        top: 0,
        bottom: 0,
      }),
    });
  const pedB = (depth: number, tallerPixels = 0) =>
    makePedestrian(1000, {
      depth,
      tallerPixels,
      look: makeLook({
        appearance: "business",
        sex: "man",
        skin: 0.99,
        hair: 0.99,
        top: 0.99,
        bottom: 0.99,
      }),
    });

  it("covers figures on higher lines with those on lower lines, across all four depths and with enemies", () => {
    const base = draw(1000, { character: { activity: hidden } });

    // Pedestrian depths: -12 behind -6, -6 behind +3, +3 behind +6.
    for (let i = 0; i < DEPTHS.length - 1; i++) {
      const high = pedA(DEPTHS[i]);
      const low = pedB(DEPTHS[i + 1]);
      const highOnly = draw(1000, {
        character: { activity: hidden },
        pedestrians: [high],
      });
      const lowOnly = draw(1000, {
        character: { activity: hidden },
        pedestrians: [low],
      });
      // Pass low before high in the list to prove depth decides, not list order.
      const both = draw(1000, {
        character: { activity: hidden },
        pedestrians: [low, high],
      });
      expectCovers(
        base,
        highOnly,
        lowOnly,
        both,
        `depth ${DEPTHS[i + 1]} over ${DEPTHS[i]}`,
      );
    }

    // Character covers -12 and -6; +3 and +6 cover the character.
    const charOnly = draw(1000);
    for (const depth of [-12, -6]) {
      const p = pedB(depth);
      const pedOnly = draw(1000, {
        character: { activity: hidden },
        pedestrians: [p],
      });
      const both = draw(1000, { pedestrians: [p] });
      expectCovers(base, pedOnly, charOnly, both, `character over ${depth}`);
    }
    for (const depth of [3, 6]) {
      const p = pedB(depth);
      const pedOnly = draw(1000, {
        character: { activity: hidden },
        pedestrians: [p],
      });
      const both = draw(1000, { pedestrians: [p] });
      expectCovers(base, charOnly, pedOnly, both, `${depth} over character`);
    }

    // Enemy (on character line) covers -6 and is covered by +3.
    const robber: Enemy = {
      kind: "robber",
      x: 1000,
      facing: "right",
      mode: "chasing",
      chasedMs: 0,
    };
    const enemyOnly = draw(1000, {
      character: { activity: hidden },
      enemies: [robber],
    });
    const behindEnemy = pedB(-6);
    expectCovers(
      base,
      draw(1000, {
        character: { activity: hidden },
        pedestrians: [behindEnemy],
      }),
      enemyOnly,
      draw(1000, {
        character: { activity: hidden },
        enemies: [robber],
        pedestrians: [behindEnemy],
      }),
      "enemy over -6",
    );
    const frontOfEnemy = pedB(3);
    expectCovers(
      base,
      enemyOnly,
      draw(1000, {
        character: { activity: hidden },
        pedestrians: [frontOfEnemy],
      }),
      draw(1000, {
        character: { activity: hidden },
        enemies: [robber],
        pedestrians: [frontOfEnemy],
      }),
      "+3 over enemy",
    );

    // Same depth line: later pedestrian in the list covers earlier one.
    const first = pedA(-6);
    const second = pedB(-6);
    expectCovers(
      base,
      draw(1000, { character: { activity: hidden }, pedestrians: [first] }),
      draw(1000, { character: { activity: hidden }, pedestrians: [second] }),
      draw(1000, {
        character: { activity: hidden },
        pedestrians: [first, second],
      }),
      "later pedestrian over earlier on same depth",
    );
  });

  it("shows a taller figure behind a shorter one while the shorter still covers the overlap", () => {
    const base = draw(1000, { character: { activity: hidden } });
    const tallBehind = pedB(-6, 4);
    const shortFront = pedA(3, -4);

    const tallOnly = draw(1000, {
      character: { activity: hidden },
      pedestrians: [tallBehind],
    });
    const shortOnly = draw(1000, {
      character: { activity: hidden },
      pedestrians: [shortFront],
    });
    const both = draw(1000, {
      character: { activity: hidden },
      pedestrians: [shortFront, tallBehind],
    });

    expectCovers(
      base,
      tallOnly,
      shortOnly,
      both,
      "short +3 over tall -6 on overlap",
    );

    const tallPixels = diff(base, tallOnly);
    const shortTop = Math.min(...diff(base, shortOnly).map(({ y }) => y));
    const headAbove = tallPixels.filter(({ y }) => y < shortTop);
    expect(headAbove.length).toBeGreaterThan(10);
    for (const { x, y, colour } of headAbove) {
      expect(both.at(x, y), `tall head visible at ${x},${y}`).toBe(colour);
    }
  });

  it("updates coverage as the character walks up into a doorway or subway door, with character drawn first on a tie", () => {
    const base = draw(1000, { character: { activity: hidden } });
    const atMinus6 = pedB(-6);
    const atMinus12 = pedB(-12);
    const ped6Only = draw(1000, {
      character: { activity: hidden },
      pedestrians: [atMinus6],
    });
    const ped12Only = draw(1000, {
      character: { activity: hidden },
      pedestrians: [atMinus12],
    });

    const entering = (
      elapsedMs: number,
    ): GameState["character"]["activity"] => ({
      kind: "entering",
      elapsedMs,
      durationMs: 1000,
      place: "allNightStore",
    });

    // done = 0.2 -> character feet = 140 > 138 (-6): character still covers -6.
    expectCovers(
      base,
      ped6Only,
      draw(1000, { character: { activity: entering(200) } }),
      draw(1000, {
        character: { activity: entering(200) },
        pedestrians: [atMinus6],
      }),
      "entering 0.2 over -6",
    );

    // done = 0.3 -> character feet = 138 === 138 (-6): tie -> character first, so -6 covers character.
    expectCovers(
      base,
      draw(1000, { character: { activity: entering(300) } }),
      ped6Only,
      draw(1000, {
        character: { activity: entering(300) },
        pedestrians: [atMinus6],
      }),
      "-6 over entering 0.3 (tie)",
    );

    // done = 0.4 -> character feet = 136: -6 covers character, character still covers -12 (132).
    expectCovers(
      base,
      ped12Only,
      draw(1000, { character: { activity: entering(400) } }),
      draw(1000, {
        character: { activity: entering(400) },
        pedestrians: [atMinus12],
      }),
      "entering 0.4 over -12",
    );

    // done = 0.6 -> character feet = 132 === 132 (-12): tie -> -12 covers character.
    expectCovers(
      base,
      draw(1000, { character: { activity: entering(600) } }),
      ped12Only,
      draw(1000, {
        character: { activity: entering(600) },
        pedestrians: [atMinus12],
      }),
      "-12 over entering 0.6 (tie)",
    );

    // Subway boarding at done = 0.8 -> character feet = 128: -12 covers character, enemy stays at FEET_Y over -12.
    const boarding: GameState["character"]["activity"] = {
      kind: "boarding",
      elapsedMs: 800,
      durationMs: 1000,
      to: "West City",
    };
    expectCovers(
      base,
      draw(1000, { character: { activity: boarding } }),
      ped12Only,
      draw(1000, {
        character: { activity: boarding },
        pedestrians: [atMinus12],
      }),
      "-12 over boarding 0.8",
    );

    const robber: Enemy = {
      kind: "robber",
      x: 1000,
      facing: "right",
      mode: "passing",
      chasedMs: 0,
    };
    expectCovers(
      base,
      ped12Only,
      draw(1000, { character: { activity: hidden }, enemies: [robber] }),
      draw(1000, {
        character: { activity: entering(800) },
        enemies: [robber],
        pedestrians: [atMinus12],
      }),
      "enemy stays at FEET_Y over -12 while character enters",
    );
  });

  it("draws items in front of all pedestrians and draws the jailed character behind all pedestrians", () => {
    const base = draw(1000, { character: { activity: hidden } });
    const lowest = pedB(6);
    const banknote: Item = { id: 1, kind: "banknote", x: 1000 };
    const itemOnly = draw(1000, {
      character: { activity: hidden },
      items: [banknote],
    });
    const pedOnly = draw(1000, {
      character: { activity: hidden },
      pedestrians: [lowest],
    });
    const bothItem = draw(1000, {
      character: { activity: hidden },
      items: [banknote],
      pedestrians: [lowest],
    });
    const pedMap = toMap(diff(base, pedOnly));
    const itemPixels = diff(base, itemOnly);
    expect(itemPixels.some(({ x, y }) => pedMap.has(`${x},${y}`))).toBe(true);
    for (const { x, y, colour } of itemPixels) {
      expect(bothItem.at(x, y), `item at ${x},${y}`).toBe(colour);
    }

    // Jailed character in South City cell is behind a pedestrian on the highest line (-12).
    const jailedBase = draw(JAIL_X, { character: { activity: hidden } });
    const jailedOnly = draw(JAIL_X, {
      character: {
        facing: "right",
        activity: { kind: "jailed", elapsedMs: 0, durationMs: 5000 },
      },
    });
    const outside = makePedestrian(JAIL_X, {
      depth: -12,
      look: makeLook({ appearance: "punk", top: 0.9, bottom: 0.1 }),
    });
    const outsideOnly = draw(JAIL_X, {
      character: { activity: hidden },
      pedestrians: [outside],
    });
    const jailedWithPed = draw(JAIL_X, {
      character: {
        facing: "right",
        activity: { kind: "jailed", elapsedMs: 0, durationMs: 5000 },
      },
      pedestrians: [outside],
    });
    expectCovers(
      jailedBase,
      jailedOnly,
      outsideOnly,
      jailedWithPed,
      "-12 pedestrian over jailed character",
    );
  });

  it("draws pedestrians across the end of the line and skips those out of sight", () => {
    const baseEnd = draw(LINE_LENGTH - 20, { character: { activity: hidden } });
    const shownEnd = draw(LINE_LENGTH - 20, {
      character: { activity: hidden },
      pedestrians: [makePedestrian(30, { depth: -6 })],
    });
    const pixels = diff(baseEnd, shownEnd);
    expect(pixels.length).toBeGreaterThan(50);
    const center =
      (Math.min(...pixels.map(({ x }) => x)) +
        Math.max(...pixels.map(({ x }) => x))) /
      2;
    expect(Math.abs(center - (middle + 50))).toBeLessThan(4);

    const base = draw(1000, { character: { activity: hidden } });
    const far = draw(1000, {
      character: { activity: hidden },
      pedestrians: [makePedestrian(1300)],
    });
    expect(diff(base, far)).toEqual([]);
  });
});

describe("drawPedestrian: appearances, height, legs, direction and colours", () => {
  const nonNightlife: readonly Appearance[] = [
    "homeless",
    "blueCollar",
    "casual",
    "business",
    "punk",
  ];
  const sexes = ["woman", "man"] as const;

  function renderPed(ped: Pedestrian, isDay: boolean) {
    const { fill, pixels } = makeFill();
    drawPedestrian(fill, ped, isDay, 50, FEET_Y);
    return pixels;
  }

  it.each([
    { name: "daytime", isDay: true, palette: daytime },
    { name: "night", isDay: false, palette: night },
  ])(
    "tells every appearance of both sexes and the three nightlife styles apart from each other, the character and the enemies in $name",
    ({ isDay, palette }) => {
      const variants: { label: string; look: Look }[] = [];
      for (const sex of sexes) {
        for (const appearance of nonNightlife) {
          variants.push({
            label: `${appearance}-${sex}`,
            look: makeLook({ appearance, sex }),
          });
        }
        for (const city of ["South City", "West City", "North City"] as const) {
          variants.push({
            label: `nightlife-${sex}-${city}`,
            look: makeLook({ appearance: "nightlife", sex, city }),
          });
        }
      }

      const state = startGame(testConfig, seededRandom());
      const artwork = realArtwork();
      const signatureOfDrawn = (draw: (stage: Stage) => void) => {
        const { fill, pixels } = makeFill();
        const surface: Surface = {
          fill,
          draw: ({ width, height, data }, x, y) => {
            for (let i = 0; i < width * height; i++) {
              const [red, green, blue, alpha] = data.subarray(4 * i);
              if (alpha > 0) {
                const number = (red << 16) | (green << 8) | blue;
                const colour = `#${number.toString(16).padStart(6, "0")}`;
                fill(colour, x + (i % width), y + Math.floor(i / width), 1, 1);
              }
            }
          },
        };
        draw({ surface, artwork, figures: createFigures(artwork), isDay });
        return signatureOf(pixels);
      };
      const characters = [0, 5].map((haircutUntilDay) =>
        signatureOfDrawn((stage) =>
          drawCharacter(
            stage,
            { ...state, player: { ...state.player, haircutUntilDay } },
            testConfig,
            50,
            FEET_Y,
          ),
        ),
      );
      const enemies = (
        ["robber", "police", "taxCollector"] as readonly EnemyKind[]
      ).map((kind) =>
        signatureOfDrawn((stage) =>
          drawEnemy(
            stage,
            {
              kind,
              x: 1000,
              facing: "right",
              mode: "chasing",
              chasedMs: 0,
            },
            palette,
            50,
            FEET_Y,
          ),
        ),
      );
      const reserved = new Set([...characters, ...enemies]);

      const seen = new Map<string, string>();
      for (const { label, look } of variants) {
        const pixels = renderPed(makePedestrian(1000, { look }), isDay);
        expect(pixels.size, label).toBeGreaterThan(50);
        const sig = signatureOf(pixels);
        expect(reserved.has(sig), `${label} matches character/enemy`).toBe(
          false,
        );
        expect(
          seen.get(sig),
          `${label} duplicates ${seen.get(sig) ?? ""}`,
        ).toBeUndefined();
        seen.set(sig, label);
      }
      expect(seen.size).toBe(variants.length);

      // East City nightlife also differs from South City and North City for both sexes.
      for (const sex of sexes) {
        const eastSig = signatureOf(
          renderPed(
            makePedestrian(1000, {
              look: makeLook({
                appearance: "nightlife",
                sex,
                city: "East City" as CityName,
              }),
            }),
            isDay,
          ),
        );
        const southSig = signatureOf(
          renderPed(
            makePedestrian(1000, {
              look: makeLook({
                appearance: "nightlife",
                sex,
                city: "South City",
              }),
            }),
            isDay,
          ),
        );
        const northSig = signatureOf(
          renderPed(
            makePedestrian(1000, {
              look: makeLook({
                appearance: "nightlife",
                sex,
                city: "North City",
              }),
            }),
            isDay,
          ),
        );
        expect(eastSig).not.toBe(southSig);
        expect(eastSig).not.toBe(northSig);
      }
    },
  );

  it("changes the head for long hair, beard and helmet", () => {
    const shortHair = signatureOf(
      renderPed(
        makePedestrian(1000, {
          look: makeLook({ sex: "woman", isLongHaired: false }),
        }),
        true,
      ),
    );
    const longHair = signatureOf(
      renderPed(
        makePedestrian(1000, {
          look: makeLook({ sex: "woman", isLongHaired: true }),
        }),
        true,
      ),
    );
    expect(longHair).not.toBe(shortHair);

    const cleanShaven = signatureOf(
      renderPed(
        makePedestrian(1000, {
          look: makeLook({ sex: "man", isBearded: false }),
        }),
        true,
      ),
    );
    const bearded = signatureOf(
      renderPed(
        makePedestrian(1000, {
          look: makeLook({ sex: "man", isBearded: true }),
        }),
        true,
      ),
    );
    expect(bearded).not.toBe(cleanShaven);

    const noHelmet = signatureOf(
      renderPed(
        makePedestrian(1000, {
          look: makeLook({
            appearance: "blueCollar",
            sex: "man",
            hasHelmet: false,
          }),
        }),
        true,
      ),
    );
    const withHelmet = signatureOf(
      renderPed(
        makePedestrian(1000, {
          look: makeLook({
            appearance: "blueCollar",
            sex: "man",
            hasHelmet: true,
          }),
        }),
        true,
      ),
    );
    expect(withHelmet).not.toBe(noHelmet);
  });

  it("varies height by tallerPixels from -4 to +4 with feet standing above bottom", () => {
    const boundsOf = (tallerPixels: number) => {
      const pixels = renderPed(
        makePedestrian(1000, { tallerPixels, look: makeLook() }),
        true,
      );
      const ys = [...pixels.keys()].map((key) => Number(key.split(",")[1]));
      return {
        minY: Math.min(...ys),
        maxY: Math.max(...ys),
        height: Math.max(...ys) - Math.min(...ys) + 1,
      };
    };

    const normal = boundsOf(0);
    expect(normal.maxY).toBe(FEET_Y - 1);
    expect(normal.height).toBeGreaterThanOrEqual(32);
    expect(normal.height).toBeLessThanOrEqual(35);

    for (let delta = -4; delta <= 4; delta++) {
      const current = boundsOf(delta);
      expect(current.maxY, `delta ${delta} feet`).toBe(FEET_Y - 1);
      expect(current.height, `delta ${delta} height`).toBe(
        normal.height + delta,
      );
    }
  });

  it("alternates two leg positions every 8 pixels of world position and mirrors both directions", () => {
    for (const look of [
      makeLook({ appearance: "casual", sex: "man" }),
      makeLook({ appearance: "nightlife", sex: "woman", city: "North City" }),
    ]) {
      const firstStride = new Set<string>();
      const secondStride = new Set<string>();
      for (let pos = 0; pos < 8; pos++) {
        firstStride.add(
          signatureOf(renderPed(makePedestrian(pos, { look }), true)),
        );
      }
      for (let pos = 8; pos < 16; pos++) {
        secondStride.add(
          signatureOf(renderPed(makePedestrian(pos, { look }), true)),
        );
      }
      expect(firstStride.size).toBe(1);
      expect(secondStride.size).toBe(1);
      expect([...firstStride][0]).not.toBe([...secondStride][0]);

      const rightPixels = renderPed(
        makePedestrian(1000, { facing: "right", look }),
        true,
      );
      const leftPixels = renderPed(
        makePedestrian(1000, { facing: "left", look }),
        true,
      );
      expect(signatureOf(leftPixels)).not.toBe(signatureOf(rightPixels));
      expect(leftPixels.size).toBe(rightPixels.size);
    }
  });

  it("provides valid colour lists with no clothes near robber black or police blue, and dims at night like the character", () => {
    const hex = /^#[0-9a-f]{6}$/i;
    for (const [name, list] of Object.entries({
      skins,
      hairs,
      clothes,
      loudClothes,
      eveningClothes,
    })) {
      expect(list.length, name).toBeGreaterThanOrEqual(2);
      for (const colour of list) {
        expect(colour, `${name}: ${colour}`).toMatch(hex);
      }
    }

    for (const [name, list] of Object.entries({
      clothes,
      loudClothes,
      eveningClothes,
    })) {
      for (const colour of list) {
        const [r, g, b] = rgb(colour);
        // Not nearly black like the robber (#1c1b20, sum 87).
        expect(r + g + b, `${name} ${colour} not near black`).toBeGreaterThan(
          120,
        );
        expect(
          colourDistance(colour, ROBBER),
          `${name} ${colour} vs robber`,
        ).toBeGreaterThan(45);
        // Not blue like the police (#2f4fa3 / #1f3673).
        expect(
          colourDistance(colour, UNIFORM),
          `${name} ${colour} vs police uniform`,
        ).toBeGreaterThan(55);
        expect(
          colourDistance(colour, UNIFORM_SHADE),
          `${name} ${colour} vs police shade`,
        ).toBeGreaterThan(55);
        expect(
          b > r + 45 && b > g + 35,
          `${name} ${colour} is police blue`,
        ).toBe(false);
      }
    }

    // Varying skin, hair, top and bottom indices changes the drawn colours.
    const baseLook = makeLook({
      appearance: "casual",
      sex: "woman",
      isLongHaired: true,
      skin: 0,
      hair: 0,
      top: 0,
      bottom: 0,
    });
    const baseSig = signatureOf(
      renderPed(makePedestrian(1000, { look: baseLook }), true),
    );
    for (const channel of ["skin", "hair", "top", "bottom"] as const) {
      const changedSig = signatureOf(
        renderPed(
          makePedestrian(1000, { look: { ...baseLook, [channel]: 0.99 } }),
          true,
        ),
      );
      expect(changedSig, channel).not.toBe(baseSig);
    }

    // At night they have the light of the lantern.
    const factors = LANTERN;

    const ped = makePedestrian(1000, { look: baseLook });
    const dayPixels = renderPed(ped, true);
    const nightPixels = renderPed(ped, false);
    expect([...nightPixels.keys()].sort()).toEqual(
      [...dayPixels.keys()].sort(),
    );
    for (const [pos, dayColour] of dayPixels) {
      const nightColour = nightPixels.get(pos)!;
      const dayRgb = rgb(dayColour);
      const nightRgb = rgb(nightColour);
      for (let i = 0; i < 3; i++) {
        expect(
          Math.abs(nightRgb[i] - Math.round(dayRgb[i] * factors[i])),
          `${pos} channel ${i}: ${dayColour} -> ${nightColour}`,
        ).toBeLessThanOrEqual(2);
      }
    }
  });
});
