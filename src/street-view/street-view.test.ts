import { describe, expect, it } from "vitest";
import { type GameState, startGame } from "../rules/game";
import type { ItemKind } from "../rules/items";
import { cities, LINE_LENGTH, VIEW_WIDTH } from "../rules/map";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { characterPicture } from "./character";
import { daytime, night } from "./palette";
import { createStreetView, GROUND_Y, VIEW_HEIGHT } from "./street-view";

const [south] = cities;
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
  hour = 12,
) {
  const recording = recordingCanvas();
  const state = startGame(testConfig, seededRandom());
  createStreetView(recording.canvas).draw({
    ...state,
    time: { ...state.time, hour },
    character: { ...state.character, x, ...character },
  });
  return recording;
}

describe("createStreetView", () => {
  it("sets the size of the canvas and fills every pixel", () => {
    const { canvas, count } = draw(1000);
    expect([canvas.width, canvas.height]).toEqual([VIEW_WIDTH, VIEW_HEIGHT]);
    expect(count()).toBe(VIEW_WIDTH * VIEW_HEIGHT);
  });

  it("fails without a drawing context", () => {
    const canvas = { getContext: () => null } as unknown as HTMLCanvasElement;
    expect(() => createStreetView(canvas)).toThrow();
  });

  it("draws the front of a building where the map places it", () => {
    const [building] = south.buildings;
    const edge = building.x + building.width;
    const recording = draw(edge + 100);
    const wall = daytime.walls[building.id].wall;
    const row = GROUND_Y - 3;
    expect(recording.at(middle - 101, row)).toBe(wall);
    expect(recording.at(middle - 100, row)).not.toBe(wall);
  });

  it("draws open land beside the city", () => {
    const recording = draw(south.length);
    expect(recording.at(middle + 60, GROUND_Y - 1)).toBe(daytime.grass);
    expect(recording.at(middle - 60, GROUND_Y - 1)).not.toBe(daytime.grass);
    expect(recording.at(middle, 0)).toBe(daytime.sky);
  });

  it("hides the end of the line", () => {
    // Open land on the left, the first building of South City on the right.
    const recording = draw(0);
    expect(recording.at(middle - 60, GROUND_Y - 1)).toBe(daytime.grass);
    expect(recording.at(middle + 60, GROUND_Y - 3)).toBe(
      daytime.walls[south.buildings[0].id].wall,
    );
    expect(draw(LINE_LENGTH - 0.2).picture()).toBe(recording.picture());
  });

  it("keeps the character in the middle, facing its way", () => {
    const right = draw(1000);
    const left = draw(1000, { facing: "left" });
    const coat = (recording: typeof right) =>
      Array.from({ length: VIEW_WIDTH }, (_, x) => x).filter(
        (x) => recording.at(x, GROUND_Y) === daytime.coat,
      );
    for (const recording of [right, left]) {
      const columns = coat(recording);
      expect(columns.length).toBeGreaterThan(0);
      expect(Math.min(...columns)).toBeGreaterThan(middle - 10);
      expect(Math.max(...columns)).toBeLessThan(middle + 10);
    }
    expect(left.picture()).not.toBe(right.picture());
  });

  it("moves the legs while walking only", () => {
    const at = (x: number, kind: "walking" | "standing") =>
      draw(x, { activity: { kind } });
    const legs = (recording: ReturnType<typeof draw>) => {
      let text = "";
      for (let y = 0; y < VIEW_HEIGHT; y++) {
        for (let x = middle - 10; x < middle + 10; x++) {
          text += recording.at(x, y) === daytime.boots ? "b" : ".";
        }
      }
      return text;
    };
    expect(legs(at(1000, "walking"))).not.toBe(legs(at(1008, "walking")));
    expect(legs(at(1000, "standing"))).toBe(legs(at(1008, "standing")));
  });

  it("uses the night palette from 8 pm to 7 am", () => {
    const { canvas, at } = recordingCanvas();
    const view = createStreetView(canvas);
    const state = startGame(testConfig, seededRandom());
    for (let hour = 0; hour < 24; hour++) {
      view.draw({ ...state, time: { ...state.time, hour } });
      const { sky } = hour >= 7 && hour < 20 ? daytime : night;
      expect(at(0, 0), `hour ${hour}`).toBe(sky);
    }
  });

  it.each([
    ["in the city", 1000],
    ["at its edge", south.length],
  ])("draws everything %s in the colours of the night", (_, x) => {
    const { walls, ...others } = night;
    const colours = new Set([
      ...Object.values(others),
      ...Object.values(walls).flatMap(({ wall, trim }) => [wall, trim]),
    ]);
    const used = new Set(draw(x, {}, 22).picture().split(","));
    expect([...used].filter((colour) => !colours.has(colour))).toEqual([]);
  });

  it("goes back to the daytime palette on the same canvas", () => {
    const { canvas, at } = recordingCanvas();
    const view = createStreetView(canvas);
    const state = startGame(testConfig, seededRandom());
    view.draw({ ...state, time: { ...state.time, hour: 6 } });
    expect(at(0, 0)).toBe(night.sky);
    view.draw(state);
    expect(at(0, 0)).toBe(daytime.sky);
  });

  /** Draws one item at a way from the character and returns its pixels as "x,y" from its middle. */
  function drawItem(kind: ItemKind, x: number, itemX: number): string[] {
    const { canvas, at } = recordingCanvas();
    const state = startGame(testConfig, seededRandom());
    createStreetView(canvas).draw({
      ...state,
      items: [{ id: 1, kind, x: itemX }],
      character: { ...state.character, x },
    });
    const pixels: string[] = [];
    for (let py = 0; py < VIEW_HEIGHT; py++) {
      for (let px = 0; px < VIEW_WIDTH; px++) {
        if (at(px, py) === daytime[kind]) {
          pixels.push(`${px - middle},${py}`);
        }
      }
    }
    return pixels;
  }

  it.each(["coin", "banknote", "bottle"] as const)(
    "draws a %s on the road at its position",
    (kind) => {
      const pixels = drawItem(kind, 1000, 1050.4);
      expect(pixels.length).toBeGreaterThan(0);
      for (const pixel of pixels) {
        const [x, y] = pixel.split(",").map(Number);
        expect(Math.abs(x - 50)).toBeLessThan(8);
        expect(y).toBeGreaterThanOrEqual(147);
      }
    },
  );

  it("draws an item across the end of the line, and none out of sight", () => {
    expect(drawItem("coin", LINE_LENGTH - 20, 30)).toEqual(
      drawItem("coin", 1000, 1050),
    );
    expect(drawItem("coin", 1000, 2000)).toEqual([]);
  });

  it("gives each kind of item a shape of its own", () => {
    const shapes = (["coin", "banknote", "bottle"] as const).map((kind) =>
      drawItem(kind, 1000, 1050).join(" "),
    );
    expect(new Set(shapes).size).toBe(3);
  });

  it("bends down and comes up again", () => {
    const at = (elapsedMs: number) =>
      characterPicture({
        x: 1000,
        facing: "right",
        activity: { kind: "pickingUp", elapsedMs, durationMs: 600, itemId: 1 },
      });
    const standing = characterPicture({
      x: 1000,
      facing: "right",
      activity: { kind: "standing" },
    });
    const heights = [0, 200, 300, 400, 590].map((ms) => at(ms).length);
    expect(heights[0]).toBeLessThan(standing.length);
    expect(heights[1]).toBeLessThan(heights[0]);
    expect(heights[2]).toBe(heights[1]);
    expect(heights[3]).toBe(heights[1]);
    expect(heights[4]).toBe(heights[0]);
  });

  it("draws the bent character in the middle, facing its way", () => {
    const activity = {
      kind: "pickingUp",
      elapsedMs: 300,
      durationMs: 600,
      itemId: null,
    } as const;
    const right = draw(1000, { activity }).picture();
    expect(right).not.toBe(draw(1000).picture());
    expect(right).not.toBe(draw(1000, { activity, facing: "left" }).picture());
  });
});
