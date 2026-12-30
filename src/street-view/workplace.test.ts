import { describe, expect, it } from "vitest";
import { cities } from "../rules/cities";
import { type GameState, startGame } from "../rules/game";
import { VIEW_WIDTH } from "../rules/map";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { drawText } from "./font";
import { daytime, night } from "./palette";
import { GROUND_Y } from "./parts";
import { createStreetView, VIEW_HEIGHT } from "./street-view";

type JobPlace = "petrol" | "carpets" | "danceHall" | "library" | "theatre";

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
  hour = 12,
  config = testConfig,
) {
  const recording = recordingCanvas();
  const state = startGame(config, seededRandom());
  createStreetView(recording.canvas, config).draw({
    ...state,
    time: { ...state.time, hour },
    character: { ...state.character, x, ...character },
  });
  return recording;
}

function shape(pixels: readonly (readonly [number, number])[]): string[] {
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
  area: { x: number; width: number; top: number; bottom: number },
): string[] {
  const text: [number, number][] = [];
  for (let y = area.top; y < area.bottom; y++) {
    for (let x = area.x; x < area.x + area.width; x++) {
      if (recording.at(middle + x, y) === colour) {
        text.push([x, y]);
      }
    }
  }
  return shape(text);
}

const JOB_PLACES = new Set<string>([
  "petrol",
  "carpets",
  "danceHall",
  "library",
  "theatre",
]);

const workplaces = cities.flatMap((city, index) => {
  const start = cities
    .slice(0, index)
    .reduce((sum, { length, openLand }) => sum + length + openLand.length, 0);
  return city.buildings.flatMap(({ id, x, width, doorway }) =>
    doorway && JOB_PLACES.has(doorway.place)
      ? [
          {
            city: city.name,
            id,
            x: start + x,
            width,
            doorX: doorway.x,
            place: doorway.place as JobPlace,
          },
        ]
      : [],
  );
});

const expectedBoards: Record<JobPlace, readonly string[]> = {
  petrol: ["12PM-5PM", "WASH CARS", "3H $9"],
  carpets: ["8AM-11AM", "CARRY CARPETS", "6H $20"],
  danceHall: ["9AM-12PM", "SWEEP FLOORS", "2H $6"],
  library: ["10AM-4PM", "SORT BOOKS", "2H $6.50"],
  theatre: ["12PM-3PM", "BUILD STAGES", "5H $16"],
};

function drawPlace(
  place: (typeof workplaces)[number],
  hour: number,
  config = testConfig,
) {
  // Character is inside so it does not cover the front.
  const activity = {
    kind: "inside",
    elapsedMs: 0,
    durationMs: 1000,
    place: place.place,
    traded: false,
  } as const;
  return draw(place.x + place.width / 2, { activity }, hour, config);
}

function boardLines(
  recording: ReturnType<typeof draw>,
  width: number,
  hour: number,
): string[][] {
  const seen = Math.min(width, VIEW_WIDTH);
  const { signText } = hour === 12 ? daytime : night;
  return [
    [GROUND_Y - 80, GROUND_Y - 66],
    [GROUND_Y - 42, GROUND_Y - 28],
    [GROUND_Y - 27, GROUND_Y - 12],
  ]
    .map(([top, bottom]) =>
      textIn(recording, signText, { x: -seen / 2, width: seen, top, bottom }),
    )
    .filter((text) => text.length > 0);
}

describe("boards of irregular places of work", () => {
  it.each(
    workplaces.flatMap((place) => [12, 22].map((hour) => ({ ...place, hour }))),
  )(
    "shows the boards of $id in $city at $hour o'clock",
    ({ hour, ...place }) => {
      const recording = drawPlace(place, hour);
      expect(boardLines(recording, place.width, hour)).toEqual(
        expectedBoards[place.place].map(shapeOfText),
      );
    },
  );

  it("updates the boards when another job is assigned to a place", () => {
    const [petrol] = workplaces.filter(({ place }) => place === "petrol");
    const config = {
      ...testConfig,
      workplaces: { ...testConfig.workplaces, petrol: "carryCarpets" as const },
    };
    const recording = drawPlace(petrol, 12, config);
    expect(boardLines(recording, petrol.width, 12)).toEqual(
      expectedBoards.carpets.map(shapeOfText),
    );
  });

  it.each(
    workplaces.flatMap((place) => [12, 22].map((hour) => ({ ...place, hour }))),
  )(
    "fits the longest title, hours and pay inside $id and left of its door at $hour o'clock",
    ({ hour, ...place }) => {
      const palette = hour === 12 ? daytime : night;
      const longest = {
        opensAt: 10,
        closesAt: 23,
        openDays: 5,
        title: "V X Z 01234567",
        hours: 12,
        payCents: 99999,
        food: 10,
        rest: 10,
        isHard: false,
      };
      const config = {
        ...testConfig,
        sweepFloors: longest,
        washCars: longest,
        carryCarpets: longest,
        sortBooks: longest,
        buildStages: longest,
      };
      const recording = drawPlace(place, hour, config);
      expect(boardLines(recording, place.width, hour)).toEqual(
        ["MON-FRI 10AM-11PM", "V X Z 01234567", "12H $999.99"].map(shapeOfText),
      );

      const frontLeft = middle - place.width / 2;
      const frontRight = frontLeft + place.width;
      const doorLeft = frontLeft + place.doorX;

      // The front is at least 84 pixels high, so the wall covers the hours board.
      const { wall, trim } = palette.walls[place.id];
      expect([wall, trim]).toContain(recording.at(frontLeft, GROUND_Y - 84));
      for (let x = frontLeft; x < frontRight; x++) {
        expect(recording.at(x, GROUND_Y - 80)).not.toBe(palette.sky);
      }

      // Every pixel of the boards stays inside the front and strictly left of the door.
      for (let y = GROUND_Y - 80; y < GROUND_Y; y++) {
        for (let x = frontLeft; x < frontRight; x++) {
          const colour = recording.at(x, y);
          if (colour === palette.sign || colour === palette.signText) {
            expect(x, `board pixel at (${x},${y})`).toBeGreaterThanOrEqual(
              frontLeft,
            );
            expect(x, `board pixel at (${x},${y})`).toBeLessThan(doorLeft);
          }
        }
      }
    },
  );

  it("has distinct glyphs for V, X and Z in the font", () => {
    const shapes = ["V", "X", "Z"].map(shapeOfText);
    for (const glyph of shapes) {
      expect(glyph.length).toBeGreaterThan(0);
    }
    expect(new Set(shapes.map((glyph) => glyph.join(" "))).size).toBe(3);
  });

  it("opens and closes the doorway of a place of work by its job's hours", () => {
    const [petrol] = workplaces.filter(({ place }) => place === "petrol");
    const doorAt = (hour: number) => {
      // Stand beside the door so the character does not cover it.
      const recording = draw(petrol.x + petrol.doorX + 50, {}, hour);
      return recording.at(middle - 50 + 12, GROUND_Y - 30);
    };
    expect([11, 12, 16, 17].map(doorAt)).toEqual([
      daytime.door,
      daytime.doorLight,
      daytime.doorLight,
      daytime.door,
    ]);
  });
});

describe("dark picture while reading or working", () => {
  it("fills every pixel with the dark colour of the ride in daytime and at night", () => {
    const [petrol] = workplaces.filter(({ place }) => place === "petrol");
    const activities: readonly GameState["character"]["activity"][] = [
      { kind: "riding", elapsedMs: 500, durationMs: 1500, to: "West City" },
      { kind: "reading", place: "petrol" },
      { kind: "working", job: "washCars", elapsedMs: 500, durationMs: 2000 },
    ];
    const [ride, ...others] = activities.flatMap((activity) =>
      [12, 22].map((hour) => {
        const recording = draw(
          petrol.x + petrol.doorX + 12,
          { activity },
          hour,
        );
        expect(recording.count()).toBe(VIEW_WIDTH * VIEW_HEIGHT);
        return new Set(recording.picture().split(","));
      }),
    );
    expect(ride.size).toBe(1);
    for (const colours of others) {
      expect(colours).toEqual(ride);
    }
  });

  it("keeps showing the street while entering a place of work", () => {
    const [petrol] = workplaces.filter(({ place }) => place === "petrol");
    const recording = draw(petrol.x + petrol.doorX + 12, {
      activity: {
        kind: "entering",
        elapsedMs: 500,
        durationMs: 1000,
        place: "petrol",
      },
    });
    expect(recording.at(0, 0)).toBe(daytime.sky);
  });
});
