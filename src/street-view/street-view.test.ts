import { describe, expect, it } from "vitest";
import { cities, type DoorwayKind, type PlaceKind } from "../rules/cities";
import { type GameState, startGame } from "../rules/game";
import type { ItemKind } from "../rules/items";
import { LINE_LENGTH, VIEW_WIDTH } from "../rules/map";
import { runDown as runDownOf } from "../rules/survival";
import { trade } from "../rules/trades";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { drawText } from "./font";
import { daytime, night } from "./palette";
import { GROUND_Y } from "./parts";
import { createStreetView, VIEW_HEIGHT } from "./street-view";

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
  time: number | Partial<GameState["time"]> = 12,
  config = testConfig,
  player: Partial<GameState["player"]> = {},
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
    player: { ...state.player, ...player },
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
    expect(() => createStreetView(canvas, testConfig)).toThrow();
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
    const view = createStreetView(canvas, testConfig);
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
    ["at a doorway", 914],
    ["at a pawn shop", 2520],
    ["at the junkyard", 200],
    ["at a sign", south.length + 100],
    ["at the station", south.station.x + 160],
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
    const view = createStreetView(canvas, testConfig);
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
    createStreetView(canvas, testConfig).draw({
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

  /** The pixels of the character, as columns from its middle and rows. */
  function characterPixels(
    facing: "left" | "right",
    activity: GameState["character"]["activity"],
    at = 1000,
  ): { x: number; y: number; colour: string }[] {
    const recording = draw(at, { facing, activity });
    const { hair, cap, skin, scarf, coat, coatShade, trousers, boots } =
      daytime;
    const colours = [hair, cap, skin, scarf, coat, coatShade, trousers, boots];
    const pixels = [];
    for (let y = 0; y < VIEW_HEIGHT; y++) {
      for (let x = 0; x < VIEW_WIDTH; x++) {
        const colour = recording.at(x, y);
        if (colour && colours.includes(colour)) {
          pixels.push({ x: x - middle, y, colour });
        }
      }
    }
    return pixels;
  }

  const pickingUp = (elapsedMs: number) =>
    ({ kind: "pickingUp", elapsedMs, durationMs: 600, itemId: null }) as const;

  it("bends down and comes up again with the feet on the same place", () => {
    const [standing, ...bending] = [
      { kind: "standing" } as const,
      ...[0, 200, 300, 400, 590].map(pickingUp),
    ].map((activity) => {
      const rows = characterPixels("right", activity).map(({ y }) => y);
      return { top: Math.min(...rows), bottom: Math.max(...rows) };
    });
    const [down, bent] = bending.map(({ top }) => top);
    expect(down).toBeGreaterThan(standing.top);
    expect(bent).toBeGreaterThan(down);
    expect(bending.map(({ top }) => top)).toEqual([
      down,
      bent,
      bent,
      bent,
      down,
    ]);
    for (const { bottom } of bending) {
      expect(bottom).toBe(standing.bottom);
    }
  });

  it.each([0, 300])(
    "keeps the bending character in the middle, facing its way (%d ms)",
    (ms) => {
      const right = characterPixels("right", pickingUp(ms));
      const boots = right.filter(({ colour }) => colour === daytime.boots);
      expect(boots.length).toBeGreaterThan(0);
      for (const { x } of boots) {
        expect(Math.abs(x)).toBeLessThan(10);
      }
      const key = ({ x, y, colour }: (typeof right)[number]) =>
        `${x},${y},${colour}`;
      const mirrored = right.map((pixel) => key({ ...pixel, x: -1 - pixel.x }));
      const left = characterPixels("left", pickingUp(ms)).map(key);
      expect(left.sort()).toEqual(mirrored.sort());
      expect(left).not.toEqual(right.map(key).sort());
    },
  );

  it("shows an open, lit doorway and closed doors elsewhere", () => {
    // Beside each door, so that the character does not cover it.
    const doorAt = (x: number) => {
      const recording = draw(x + 60);
      return recording.at(middle - 60, GROUND_Y - 30);
    };
    expect(doorAt(914)).toBe(daytime.doorLight);
    // The shop with the tools cannot be entered.
    expect(doorAt(4894)).toBe(daytime.door);
  });

  it("shows the character from behind, going into the doorway", () => {
    const goingIn = (elapsedMs: number, facing: "left" | "right" = "right") =>
      characterPixels(
        facing,
        {
          kind: "entering",
          elapsedMs,
          durationMs: 1000,
          place: "allNightStore",
        },
        914,
      );
    const bottom = (pixels: ReturnType<typeof goingIn>) =>
      Math.max(...pixels.map(({ y }) => y));
    const [start, half, end] = [0, 500, 990].map((ms) => goingIn(ms));
    expect(start.length).toBeGreaterThan(0);
    expect(bottom(half)).toBeLessThan(bottom(start));
    expect(bottom(end)).toBeLessThan(bottom(half));
    expect(bottom(end)).toBeLessThanOrEqual(GROUND_Y);
    // From behind there is no side to face, and it is not the picture from the side.
    expect(goingIn(0, "left")).toEqual(start);
    expect(start).not.toEqual(
      characterPixels("right", { kind: "standing" }, 914),
    );
    for (const { x } of [...start, ...half, ...end]) {
      expect(Math.abs(x)).toBeLessThan(10);
    }
  });

  it("shows the street without the character while it is inside", () => {
    const inside = {
      kind: "inside",
      elapsedMs: 500,
      durationMs: 2000,
      place: "allNightStore",
      traded: false,
    } as const;
    expect(characterPixels("right", inside, 914)).toEqual([]);
    const recording = draw(914, { activity: inside });
    expect(recording.count()).toBe(VIEW_WIDTH * VIEW_HEIGHT);
    expect(recording.at(middle, GROUND_Y - 30)).toBe(daytime.doorLight);
  });

  /** Each city with its position on the line. */
  const places = cities.map((city, index) => ({
    ...city,
    start: cities
      .slice(0, index)
      .reduce((sum, { length, openLand }) => sum + length + openLand.length, 0),
  }));

  it.each(places)(
    "draws both edges of $name",
    ({ start, length, buildings }) => {
      const row = GROUND_Y - 3;
      const first = buildings[0];
      const last = buildings[buildings.length - 1];
      // The character stands beside the edge and does not cover it.
      const left = draw(start + 50);
      expect(left.at(middle - 53, GROUND_Y - 1)).toBe(daytime.grass);
      expect(left.at(middle - 47, row)).toBe(daytime.walls[first.id].wall);
      const right = draw(start + length - 50);
      expect(right.at(middle + 47, row)).toBe(daytime.walls[last.id].wall);
      expect(right.at(middle + 53, GROUND_Y - 1)).toBe(daytime.grass);
    },
  );

  it("draws the front of every building", () => {
    const { canvas, at } = recordingCanvas();
    const view = createStreetView(canvas, testConfig);
    const state = startGame(testConfig, seededRandom());
    for (const { start, buildings } of places) {
      for (const { id, x } of buildings) {
        const character = { ...state.character, x: start + x + 50 };
        view.draw({ ...state, character });
        expect(at(middle - 47, GROUND_Y - 3), id).toBe(daytime.walls[id].wall);
      }
    }
  });

  /** Moves pixels to the top left corner, so that only their shape counts. */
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

  it.each(
    places.flatMap(({ start, length, openLand }) =>
      openLand.signs.map((sign) => ({ ...sign, x: start + length + sign.x })),
    ),
  )("draws the sign between $left and $right at $x", ({ x, left, right }) => {
    const recording = draw(x);
    const text: [number, number][] = [];
    for (let py = 0; py < GROUND_Y; py++) {
      for (let px = middle - 60; px < middle + 60; px++) {
        if (recording.at(px, py) === daytime.signText) {
          text.push([px, py]);
        }
      }
    }
    expect(text.length).toBeGreaterThan(0);
    // Two lines of letters that are 10 pixels high.
    const top = Math.min(...text.map(([, y]) => y));
    const upper = text.filter(([, y]) => y < top + 10);
    const lower = text.filter(([, y]) => y >= top + 10);
    expect(shape(upper)).toEqual(shapeOfText(`← ${left.toUpperCase()}`));
    expect(shape(lower)).toEqual(shapeOfText(`${right.toUpperCase()} →`));
  });

  const stations = places.map(({ name, start, station }) => ({
    ...station,
    name,
    start: start + station.x,
  }));

  /** The shape of all text inside an area; x is from the middle of the picture. */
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

  const palettes = [
    { hour: 12, palette: daytime },
    { hour: 22, palette: night },
  ];

  it.each(
    stations.flatMap((station) =>
      palettes.map((time) => ({ ...station, ...time })),
    ),
  )(
    "draws the station in $name at $hour o'clock",
    ({ name, start, window, doors, hour, palette }) => {
      for (const { to, x, width } of doors) {
        const label = to.replace(" City", "").toUpperCase();
        // The character stands beside the door and does not cover it.
        const recording = draw(start + x + width + 10, {}, hour);
        const left = -width - 10;
        const rows = Array.from({ length: 40 }, (_, i) => GROUND_Y - 1 - i);
        const colours = rows.map((y) => recording.at(middle + left + 10, y));
        const open = to !== name;
        expect(colours.includes(palette.stairs), to).toBe(open);
        expect(colours.includes(palette.stairwell), to).toBe(open);
        expect(colours.includes(palette.door), to).toBe(!open);
        expect(colours).not.toContain(palette.doorLight);
        expect(
          textIn(recording, palette.signText, {
            x: left - 9,
            width: width + 18,
            top: GROUND_Y - 62,
            bottom: GROUND_Y - 44,
          }),
          to,
        ).toEqual(shapeOfText(label));
      }

      const recording = draw(start + window.x + window.width + 20, {}, hour);
      const left = -window.width - 20;
      const glass = recording.at(middle + left + 10, GROUND_Y - 36);
      expect(glass).toBe(palette.doorLight);
      // Unlike a doorway it does not reach the ground.
      expect(recording.at(middle + left + 10, GROUND_Y - 1)).not.toBe(glass);
      expect(
        textIn(recording, palette.signText, {
          x: left,
          width: window.width,
          top: GROUND_Y - 78,
          bottom: GROUND_Y - 62,
        }),
      ).toEqual(shapeOfText("TICKET"));
      expect(
        textIn(recording, palette.signText, {
          x: left,
          width: window.width,
          top: GROUND_Y - 62,
          bottom: GROUND_Y - 46,
        }),
      ).toEqual(shapeOfText("$1.50"));

      const middleOfDoors = draw(start + 96, {}, hour);
      expect(
        textIn(middleOfDoors, palette.signText, {
          x: -60,
          width: 120,
          top: GROUND_Y - 86,
          bottom: GROUND_Y - 66,
        }),
      ).toEqual(shapeOfText("SUBWAY"));
    },
  );

  const boards: Record<DoorwayKind, readonly string[]> = {
    allNightStore: ["24 HOURS", "BOTTLES $0.20", "SNACK $1"],
    foodShop: ["MON-FRI 9AM-5PM", "BOTTLES $0.20", "SNACK $1.10"],
    wineShop: ["MON-FRI 9AM-5PM", "BOTTLES $0.20", "WINE $2"],
    liquorStore: ["24 HOURS", "BOTTLES $0.20", "GIN $2.10"],
    bar: ["8PM-7AM", "DRINK $2.20"],
    snackBar: ["7AM-10PM", "SNACK $1.20"],
    allNightSnackBar: ["24 HOURS", "SNACK $1.30"],
    restaurant: ["7AM-10PM", "MEAL $4"],
    soupKitchen: ["11AM-3PM", "FREE SOUP"],
    pawnShop: ["MON-FRI 9AM-5PM", "WE BUY TICKETS", "$1.70 EACH"],
    barber: ["9AM-8PM", "HAIRCUT $4.20"],
    butcher: ["MON-FRI 9AM-5PM", "4 BONES $1.40"],
    junkyard: ["24 HOURS", "BONE FOR 3 BOTTLES"],
    hostel: ["8PM-7AM", "NIGHT $1.80"],
    westRooms: ["24 HOURS", "WEEK $10"],
    westFlat: ["24 HOURS", "WEEK $19"],
    eastRooms: ["24 HOURS", "WEEK $21"],
    northLoft: ["24 HOURS", "WEEK $41"],
    highSchool: ["MON-FRI 8AM-9AM", "FREE", "TO 3PM"],
    college: ["MON-FRI 10AM-11AM", "BUSINESS", "$21 TO 6PM"],
    bank: ["9AM-8PM", "INTEREST", "2% A DAY"],
    packer: ["MON-FRI 8AM-9AM", "PACKER", "$50 TO 3PM"],
    clerk: ["MON-FRI 8AM-9AM", "CLERK", "$100 TO 4PM"],
    manager: ["MON-FRI 8AM-9AM", "MANAGER", "$1000 TO 5PM"],
    director: ["MON-FRI 8AM-9AM", "DIRECTOR", "$5000 TO 6PM"],
    petrol: ["12PM-5PM", "WASH CARS", "3H $9"],
    carpets: ["8AM-11AM", "CARRY CARPETS", "6H $20"],
    danceHall: ["9AM-12PM", "SWEEP FLOORS", "2H $6"],
    library: ["10AM-4PM", "SORT BOOKS", "2H $6.50"],
    theatre: ["12PM-3PM", "BUILD STAGES", "5H $16"],
  };

  const shops = places.flatMap(({ name, start, buildings }) =>
    buildings.flatMap(({ id, x, width, doorway }) =>
      doorway ? [{ name, id, width, place: doorway.place, x: start + x }] : [],
    ),
  );

  /** The text on the boards of a place from top to bottom, without its name. */
  function boardsOf(
    place: PlaceKind,
    hour = 12,
    config = testConfig,
    player: Partial<GameState["player"]> = {},
  ) {
    const [shop] = shops.filter((candidate) => candidate.place === place);
    return boardsOfShop(shop, hour, config, player);
  }

  function boardsOfShop(
    { x, width, place }: (typeof shops)[number],
    hour: number,
    config = testConfig,
    player: Partial<GameState["player"]> = {},
  ): string[][] {
    // Nobody stands before the front while the character is inside.
    const activity = {
      kind: "inside",
      elapsedMs: 0,
      durationMs: 1000,
      place,
      traded: false,
    } as const;
    const recording = draw(x + width / 2, { activity }, hour, config, player);
    // The motel is wider than the picture.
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

  it.each(shops.flatMap((shop) => [12, 22].map((hour) => ({ ...shop, hour }))))(
    "shows the boards of $id in $name at $hour o'clock",
    ({ hour, ...shop }) => {
      expect(boardsOfShop(shop, hour)).toEqual(
        boards[shop.place].map(shapeOfText),
      );
    },
  );

  it("shows the whole boards of a house to whoever stands at its door", () => {
    const beds = ["hostel", "westRooms", "westFlat", "eastRooms", "northLoft"];
    for (const { id, x, width, place } of shops) {
      if (beds.includes(place)) {
        const recording = draw(x + width - 26);
        const offer = textIn(recording, daytime.signText, {
          x: -middle,
          width: middle,
          top: GROUND_Y - 42,
          bottom: GROUND_Y - 28,
        });
        expect(offer, id).toEqual(shapeOfText(boards[place][1]));
      }
    }
  });

  it.each([
    [{ opensAt: 9, closesAt: 17, openDays: 1 }, "MON 9AM-5PM"],
    [{ opensAt: 0, closesAt: 12, openDays: 7 }, "12AM-12PM"],
    [{ opensAt: 11, closesAt: 22, openDays: 6 }, "MON-SAT 11AM-10PM"],
    [{ opensAt: 5, closesAt: 5, openDays: 2 }, "MON-TUE 24 HOURS"],
  ])("writes the hours %j as %s", (hours, expected) => {
    const foodShop = { ...testConfig.foodShop, ...hours };
    const [first] = boardsOf("foodShop", 12, { ...testConfig, foodShop });
    expect(first).toEqual(shapeOfText(expected));
  });

  it.each([12, 22])("has room for the largest prices at %d o'clock", (hour) => {
    const priceCents = 99999;
    const { hostel, westRooms } = testConfig;
    const { bottles, foodShop, pawnShop, bar, barber, butcher, junkyard } =
      testConfig;
    const config = {
      ...testConfig,
      bottles: { ...bottles, refundCents: priceCents },
      foodShop: { ...foodShop, priceCents },
      bar: { ...bar, priceCents },
      barber: { ...barber, priceCents },
      butcher: { ...butcher, priceCents, bones: 99 },
      junkyard: { ...junkyard, bottles: 99 },
      hostel: { ...hostel, priceCents },
      westRooms: { ...westRooms, priceCents },
      pawnShop: { ...pawnShop, ticketCents: priceCents },
    };
    const offers = (place: PlaceKind) => boardsOf(place, hour, config).slice(1);
    const shapes = (...lines: string[]) => lines.map(shapeOfText);
    expect(offers("foodShop")).toEqual(
      shapes("BOTTLES $999.99", "SNACK $999.99"),
    );
    expect(offers("bar")).toEqual(shapes("DRINK $999.99"));
    expect(offers("barber")).toEqual(shapes("HAIRCUT $999.99"));
    expect(offers("butcher")).toEqual(shapes("99 BONES $999.99"));
    expect(offers("junkyard")).toEqual(shapes("BONE FOR 99 BOTTLES"));
    expect(offers("hostel")).toEqual(shapes("NIGHT $999.99"));
    expect(offers("westRooms")).toEqual(shapes("WEEK $999.99"));
    expect(offers("pawnShop")).toEqual(
      shapes("WE BUY TICKETS", "$999.99 EACH"),
    );
  });

  it.each(
    (["westRooms", "westFlat", "eastRooms", "northLoft"] as const).flatMap(
      (room) => [12, 22].map((hour) => ({ room, hour })),
    ),
  )("shows the nights left in the $room at $hour o'clock", ({ room, hour }) => {
    // It is day 1.
    const until = (day: number) =>
      boardsOf(room, hour, testConfig, { roomUntilDay: { [room]: day } });
    const shapes = (...lines: string[]) => lines.map(shapeOfText);
    expect(until(8)).toEqual(shapes("24 HOURS", "YOUR ROOM", "7 NIGHTS"));
    expect(until(2)).toEqual(shapes("24 HOURS", "YOUR ROOM", "1 NIGHT"));
    expect(until(1)).toEqual(boards[room].map(shapeOfText));
    const other = room === "westRooms" ? "westFlat" : "westRooms";
    expect(
      boardsOf(other, hour, testConfig, { roomUntilDay: { [room]: 8 } }),
    ).toEqual(boards[other].map(shapeOfText));
  });

  it("writes a single bone and bottle", () => {
    const { butcher, junkyard } = testConfig;
    const config = {
      ...testConfig,
      butcher: { ...butcher, bones: 1 },
      junkyard: { ...junkyard, bottles: 1 },
    };
    const offer = (place: PlaceKind) => boardsOf(place, 12, config)[1];
    expect(offer("butcher")).toEqual(shapeOfText("1 BONE $1.40"));
    expect(offer("junkyard")).toEqual(shapeOfText("BONE FOR 1 BOTTLE"));
  });

  /** Every pixel in one of some colours as "x,y", from the middle of the picture. */
  function pixelsOf(
    recording: ReturnType<typeof draw>,
    ...colours: readonly string[]
  ): string[] {
    const pixels: string[] = [];
    for (let y = 0; y < VIEW_HEIGHT; y++) {
      for (let x = 0; x < VIEW_WIDTH; x++) {
        if (colours.includes(recording.at(x, y) ?? "")) {
          pixels.push(`${x - middle},${y}`);
        }
      }
    }
    return pixels;
  }

  const visit = { elapsedMs: 0, durationMs: 1000 };
  /** Every activity in which the character is seen on the street. */
  const activities = [
    ["standing", { kind: "standing" }],
    ["walking", { kind: "walking" }],
    ["beginning to bend", pickingUp(0)],
    ["bending down", pickingUp(300)],
    ["going in", { ...visit, kind: "entering", place: "barber" }],
    ["boarding", { ...visit, kind: "boarding", to: "West City" }],
    ["buying", { ...visit, kind: "buying" }],
  ] as unknown as readonly (readonly [
    string,
    GameState["character"]["activity"],
  ])[];
  const activitiesAndTimes = activities.flatMap(([name, activity]) =>
    palettes.map((time) => ({ name, activity, ...time })),
  );
  it.each(activitiesAndTimes)(
    "shows with a haircut less hair and more skin while $name at $hour o'clock",
    ({ activity, hour, palette }) => {
      const drawWith = (haircutDays: number) => {
        const start = { ...testConfig.start, haircutDays };
        // The legs are apart here while walking.
        return draw(1104, { activity }, hour, { ...testConfig, start });
      };
      const { hair, skin, cap, scarf, coat, coatShade, trousers, boots } =
        palette;
      const [bearded, shaven] = [0, 1].map((days) => {
        const recording = drawWith(days);
        return {
          hair: pixelsOf(recording, hair),
          skin: pixelsOf(recording, skin),
          clothes: [cap, scarf, coat, coatShade, trousers, boots].map(
            (colour) => pixelsOf(recording, colour),
          ),
        };
      });
      expect(shaven.hair.length).toBeGreaterThan(0);
      expect(shaven.hair.length).toBeLessThan(bearded.hair.length);
      expect(shaven.skin.length).toBeGreaterThan(bearded.skin.length);
      expect(shaven.clothes).toEqual(bearded.clothes);
    },
  );

  describe("the junkyard", () => {
    const [{ x, width }] = shops.filter(({ place }) => place === "junkyard");
    const door = x + width - 26;
    type Activity = GameState["character"]["activity"];
    const entering = (elapsedMs: number): Activity => ({
      kind: "entering",
      elapsedMs,
      durationMs: 1000,
      place: "junkyard",
    });
    const inside = (elapsedMs: number, traded: boolean): Activity => ({
      kind: "inside",
      elapsedMs,
      durationMs: 2000,
      place: "junkyard",
      traded,
    });
    const times = Array.from({ length: 10 }, (_, i) => i * 100);

    it.each(palettes)("has a dog at $hour o'clock", ({ hour, palette }) => {
      const see = (activity: Activity) => {
        const recording = draw(door, { activity }, hour);
        return {
          dog: pixelsOf(recording, palette.dog),
          bone: pixelsOf(recording, palette.bone),
        };
      };
      // Neither before nor after a visit, nor while somebody is in another place.
      for (const activity of [
        { kind: "standing" },
        { kind: "walking" },
        { ...entering(0), place: "foodShop" },
        { ...inside(0, false), place: "foodShop" },
      ] as Activity[]) {
        expect(see(activity)).toEqual({ dog: [], bone: [] });
      }

      const pictures = (activities: Activity[]) =>
        new Set(activities.map((activity) => JSON.stringify(see(activity))));
      const barking = pictures(times.map(entering));
      expect(barking.size).toBe(2);
      expect(pictures(times.map((ms) => inside(ms, false)))).toEqual(barking);
      const [first] = [...barking].map(
        (picture) => JSON.parse(picture) as ReturnType<typeof see>,
      );
      expect(first.dog.length).toBeGreaterThan(50);
      expect(first.bone).toEqual([]);

      const quiet = pictures(times.map((ms) => inside(ms, true)));
      expect(quiet.size).toBe(1);
      const { dog, bone } = see(inside(0, true));
      expect(dog.length).toBeGreaterThan(50);
      expect(bone.length).toBeGreaterThan(0);
      // The bone lies in the dark jaws and never directly on the heap.
      const around = new Set([...dog, ...bone]);
      for (const pixel of bone) {
        const [px, py] = pixel.split(",").map(Number);
        for (const [dx, dy] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ]) {
          expect(around).toContain(`${px + dx},${py + dy}`);
        }
      }
    });

    it("has a gate that is open or closed", () => {
      const junkyard = { opensAt: 9, closesAt: 22, openDays: 7 };
      const gateAt = (hour: number) => {
        const config = {
          ...testConfig,
          junkyard: { ...testConfig.junkyard, ...junkyard },
        };
        const recording = draw(door + 40, {}, hour, config);
        return recording.at(middle - 40, GROUND_Y - 30);
      };
      expect([8, 9, 21, 22].map(gateAt)).toEqual([
        daytime.door,
        daytime.doorLight,
        night.doorLight,
        night.door,
      ]);
    });
  });

  it("closes the doorway of a shop at its closing time", () => {
    const doorAt = (hour: number, kind: PlaceKind) => {
      const [{ x, width }] = shops.filter(({ place }) => place === kind);
      // Beside the door, so that the character does not cover it.
      const recording = draw(x + width + 20, {}, hour);
      return recording.at(middle - 20 - 26, GROUND_Y - 30);
    };
    expect([8, 9, 16, 17].map((hour) => doorAt(hour, "foodShop"))).toEqual([
      daytime.door,
      daytime.doorLight,
      daytime.doorLight,
      daytime.door,
    ]);
    // The snack bar closes at night.
    expect([21, 22].map((hour) => doorAt(hour, "snackBar"))).toEqual([
      night.doorLight,
      night.door,
    ]);
  });

  describe("a drunk character", () => {
    const LEVEL = testConfig.drunk.aboveAlcohol;
    const inside = {
      ...visit,
      kind: "inside",
      place: "barber",
      traded: false,
    } as const;

    /** The pixels of the character as "x,y" and colour, by comparison with the empty street. */
    function figure(
      character: Partial<GameState["character"]>,
      alcohol: number,
      time: Partial<GameState["time"]>,
      haircutUntilDay = 0,
    ) {
      const player = { alcohol, haircutUntilDay };
      const [street, recording] = [inside, character.activity].map((activity) =>
        draw(1104, { ...character, activity }, time, testConfig, player),
      );
      const pixels: { x: number; y: number; colour?: string }[] = [];
      for (let y = 0; y < VIEW_HEIGHT; y++) {
        for (let x = 0; x < VIEW_WIDTH; x++) {
          if (recording.at(x, y) !== street.at(x, y)) {
            pixels.push({ x: x - middle, y, colour: recording.at(x, y) });
          }
        }
      }
      return pixels;
    }
    type Figure = ReturnType<typeof figure>;
    const top = (pixels: Figure) => Math.min(...pixels.map(({ y }) => y));
    const leftOfTop = (pixels: Figure) =>
      Math.min(
        ...pixels.filter(({ y }) => y === top(pixels)).map(({ x }) => x),
      );
    /** How far each row is moved to the side of the first one, from the lowest one up. */
    const shifts = (from: Figure, to: Figure) => {
      const rows = [...new Set(from.map(({ y }) => y))].sort((a, b) => b - a);
      const left = (pixels: Figure, row: number) =>
        Math.min(...pixels.filter(({ y }) => y === row).map(({ x }) => x));
      const side = Math.sign(leftOfTop(to) - leftOfTop(from));
      // Adding 0 turns -0 into 0.
      return rows.map((row) => side * (left(to, row) - left(from, row)) + 0);
    };
    /** The lowest rows, with the boots. */
    const feet = (pixels: Figure) => {
      const bottom = Math.max(...pixels.map(({ y }) => y));
      return pixels.filter(({ y }) => y > bottom - 2);
    };

    const looks = (["left", "right"] as const).flatMap((facing) =>
      [0, 5].map((haircutUntilDay) => ({ facing, haircutUntilDay })),
    );

    it.each(activitiesAndTimes)(
      "leans to one side and the other while $name at $hour o'clock",
      ({ name, activity, hour }) => {
        const far = name === "walking" ? 4 : 2;
        for (const { facing, haircutUntilDay } of looks) {
          const look = (alcohol: number, playedMs: number) =>
            figure(
              { facing, activity },
              alcohol,
              { hour, playedMs },
              haircutUntilDay,
            );
          const sober = look(LEVEL, 0);
          expect(look(LEVEL, 400)).toEqual(sober);
          const sides = [0, 390, 400, 790, 800].map((ms) => {
            const drunk = look(LEVEL + 1, ms);
            expect(top(drunk)).toBe(top(sober));
            expect(feet(drunk)).toEqual(feet(sober));
            return leftOfTop(drunk) - leftOfTop(sober);
          });
          expect(sides.map(Math.abs)).toEqual([far, far, far, far, far]);
          const [first] = sides;
          expect(sides).toEqual([first, first, -first, -first, first]);
        }
      },
    );

    it.each([
      ["standing", 2],
      ["walking", 4],
    ] as const)("leans further from row to row while %s", (kind, far) => {
      const [sober, drunk] = [LEVEL, LEVEL + 1].map((alcohol) =>
        figure({ activity: { kind } }, alcohol, { hour: 12 }),
      );
      const moved = shifts(sober, drunk);
      expect(moved).toEqual([...moved].sort((a, b) => a - b));
      expect([...new Set(moved)]).toEqual(
        Array.from({ length: far + 1 }, (_, i) => i),
      );
    });

    it("is not disturbed by a full hour", () => {
      const standing = { activity: { kind: "standing" } } as const;
      const at = (time: Partial<GameState["time"]>) =>
        figure(standing, 50, time);
      const before = at({ hour: 12, elapsedMs: 9590, playedMs: 10_390 });
      expect(at({ hour: 13, elapsedMs: 0, playedMs: 10_390 })).toEqual(before);
      expect(at({ hour: 13, elapsedMs: 0, playedMs: 10_400 })).not.toEqual(
        before,
      );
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
      // The drink brings 50 percent, and 30 hours take it down to the level.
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

  it.each([
    [200, "$2"],
    [50, "$0.50"],
    [1234, "$12.34"],
    [99999, "$999.99"],
  ])("shows a price of %d cents as %s at the window", (cents, expected) => {
    const subway = { ...testConfig.subway, ticketPriceCents: cents };
    const [{ start, window }] = stations;
    const recording = draw(start + window.x + window.width + 20, {}, 12, {
      ...testConfig,
      subway,
    });
    const price = textIn(recording, daytime.signText, {
      x: -window.width - 20,
      width: window.width,
      top: GROUND_Y - 62,
      bottom: GROUND_Y - 46,
    });
    expect(price).toEqual(shapeOfText(expected));
  });

  it("shows the character from behind on the pavement while it buys", () => {
    const buying = (elapsedMs: number, facing: "left" | "right" = "right") =>
      characterPixels(
        facing,
        { kind: "buying", elapsedMs, durationMs: 1000 },
        stations[0].start + stations[0].window.x + 20,
      );
    const entering = characterPixels("right", {
      kind: "entering",
      elapsedMs: 0,
      durationMs: 1000,
      place: "allNightStore",
    });
    expect(buying(0)).toEqual(entering);
    expect(buying(990, "left")).toEqual(entering);
  });

  it("shows the character going in at a door of the station", () => {
    const x = stations[0].start + stations[0].doors[3].x + 12;
    const going = (kind: "boarding" | "entering", elapsedMs: number) =>
      characterPixels(
        "right",
        kind === "boarding"
          ? { kind, elapsedMs, durationMs: 1000, to: "West City" }
          : { kind, elapsedMs, durationMs: 1000, place: "allNightStore" },
        kind === "boarding" ? x : 914,
      );
    for (const ms of [0, 500, 990]) {
      expect(going("boarding", ms).length).toBeGreaterThan(0);
      expect(going("boarding", ms)).toEqual(going("entering", ms));
    }
    // The street stays visible until the character is in.
    const activity = {
      kind: "boarding",
      elapsedMs: 990,
      durationMs: 1000,
      to: "West City",
    } as const;
    const recording = draw(x, { activity });
    expect(recording.at(0, 0)).toBe(daytime.sky);
    expect(recording.at(middle, GROUND_Y + 2)).not.toBe(recording.at(0, 0));
  });

  it("shows nothing but the same dark colour during a ride and in sleep", () => {
    const time = { elapsedMs: 700, durationMs: 2000 };
    const activities = [
      { ...time, kind: "riding", to: "West City" },
      { ...time, kind: "sleeping", restPerHour: 5 },
    ] as const;
    const [day, ...others] = activities.flatMap((activity) =>
      [12, 22].map((hour) => {
        const recording = draw(1100, { activity }, hour);
        expect(recording.count()).toBe(VIEW_WIDTH * VIEW_HEIGHT);
        return new Set(recording.picture().split(","));
      }),
    );
    expect(day.size).toBe(1);
    for (const colours of others) {
      expect(colours).toEqual(day);
    }
    // Every part of the colour is dark.
    expect([...day][0]).toMatch(/^#([0-2].){3}$/);
  });
});
