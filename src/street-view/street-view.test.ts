import { describe, expect, it } from "vitest";
import { type GameState, startGame } from "../rules/game";
import { cities, LINE_LENGTH, VIEW_WIDTH } from "../rules/map";
import { testConfig } from "../testing/config";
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
  const state = startGame(testConfig);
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
    const state = startGame(testConfig);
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
    const state = startGame(testConfig);
    view.draw({ ...state, time: { ...state.time, hour: 6 } });
    expect(at(0, 0)).toBe(night.sky);
    view.draw(state);
    expect(at(0, 0)).toBe(daytime.sky);
  });
});
