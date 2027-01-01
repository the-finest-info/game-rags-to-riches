import { describe, expect, it } from "vitest";
import type { Enemy } from "../rules/enemies";
import { type GameState, startGame } from "../rules/game";
import type { Item } from "../rules/items";
import { JAIL_X, LINE_LENGTH, VIEW_WIDTH } from "../rules/map";
import { DEPTHS, type Look, type Pedestrian } from "../rules/pedestrians";
import { realArtwork } from "../testing/artwork";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { recordingSurface } from "../testing/surface";
import { createStreetView, VIEW_HEIGHT } from "./street-view";

const middle = VIEW_WIDTH / 2;
/** The main colours of the enemies in TS-3.2, which no clothes may come near. */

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
    outfit: 0,
    hairStyle: 0,
    beardStyle: 0,
    hatStyle: 0,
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
