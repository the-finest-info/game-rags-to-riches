import { describe, expect, it } from "vitest";
import {
  type BuildingId,
  cities,
  type DoorwayKind,
  type PlaceKind,
} from "../rules/cities";
import { type GameState, startGame } from "../rules/game";
import type { ItemKind } from "../rules/items";
import { type SheetName, SHEETS } from "../assets/sheets";
import { LINE_LENGTH, VIEW_WIDTH } from "../rules/map";
import { artFile, realArtwork } from "../testing/artwork";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import {
  type Area,
  clipOfFile,
  differences,
  doorAt,
  readText,
} from "../testing/street";
import { recordingSurface } from "../testing/surface";
import { GROUND_Y } from "./parts";
import { createStreetView, VIEW_HEIGHT } from "./street-view";

const [south] = cities;
const middle = VIEW_WIDTH / 2;

/** The colours of the files that the tests look for. */
const SKY = clipOfFile("street/sky").at(0, 0);
const NIGHT_SKY = clipOfFile("street/sky", false).at(0, 0);

/** The colour of the lowest row of the meadow; x counts from the left end of the open land. */
function grassAt(x: number): string | undefined {
  const meadow = clipOfFile("street/meadow");
  return meadow.at(x % meadow.width, meadow.height - 1);
}

/** The colour of a front three pixels above the pavement; x counts from its left end, from the right one if negative. */
function wallOf(id: BuildingId, x: number): string | undefined {
  const front = clipOfFile(`fronts/${id}`);
  return front.at(x < 0 ? front.width + x : x, front.height - 3);
}

function draw(
  x: number,
  character: Partial<GameState["character"]> = {},
  time: number | Partial<GameState["time"]> = 12,
  config = testConfig,
  player: Partial<GameState["player"]> = {},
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
    player: { ...state.player, ...player },
  });
  return recording;
}

describe("createStreetView", () => {
  it("fills every pixel", () => {
    expect(draw(1000).count()).toBe(VIEW_WIDTH * VIEW_HEIGHT);
  });

  it("draws the front of a building where the map places it", () => {
    const [building] = south.buildings;
    const edge = building.x + building.width;
    const recording = draw(edge + 100);
    const wall = wallOf(building.id, -1);
    const row = GROUND_Y - 3;
    expect(recording.at(middle - 101, row)).toBe(wall);
    const next = south.buildings[1];
    const yard = clipOfFile("street/yard");
    expect(recording.at(middle - 100, row)).toBe(
      next.x === edge
        ? wallOf(next.id, 0)
        : yard.at(edge % yard.width, yard.height - 3),
    );
  });

  it("draws open land beside the city", () => {
    const recording = draw(south.length);
    const last = south.buildings[south.buildings.length - 1];
    const sky = clipOfFile("street/sky");
    expect(recording.at(middle + 60, GROUND_Y - 1)).toBe(grassAt(60));
    expect(recording.at(middle - 60, GROUND_Y - 3)).toBe(wallOf(last.id, -60));
    expect(recording.at(middle, 0)).toBe(sky.at(middle % sky.width, 0));
  });

  it("hides the end of the line", () => {
    // Open land on the left, the first building of South City on the right.
    const recording = draw(0);
    const { length } = cities[cities.length - 1].openLand;
    expect(recording.at(middle - 60, GROUND_Y - 1)).toBe(grassAt(length - 60));
    expect(recording.at(middle + 60, GROUND_Y - 3)).toBe(
      wallOf(south.buildings[0].id, 60),
    );
    expect(draw(LINE_LENGTH - 0.2).picture()).toBe(recording.picture());
  });

  it("uses the colours of the night from 8 pm to 7 am", () => {
    const { surface, at } = recordingSurface();
    const view = createStreetView(surface, testConfig, realArtwork());
    const state = startGame(testConfig, seededRandom());
    for (let hour = 0; hour < 24; hour++) {
      view.draw({ ...state, time: { ...state.time, hour } });
      const sky = hour >= 7 && hour < 20 ? SKY : NIGHT_SKY;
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
    const colours = new Set<string | undefined>();
    for (const name of Object.keys(SHEETS) as SheetName[]) {
      if (/^(street|fronts|letters)/.test(name)) {
        const { file, cell } = SHEETS[name];
        const { width, height } = artFile(file);
        const size = "minHeight" in cell ? { width, height } : cell;
        for (let column = 0; column < width / size.width; column++) {
          for (let row = 0; row < height / size.height; row++) {
            const clip = clipOfFile(name, false, column, row);
            for (let i = 0; i < size.width * size.height; i++) {
              const at = [i % size.width, Math.floor(i / size.width)] as const;
              colours.add(clip.at(...at));
            }
          }
        }
      }
    }
    const emptyStreet = {
      ...startGame(testConfig, seededRandom()),
      items: [],
    };
    const recording = recordingSurface();
    createStreetView(recording.surface, testConfig, realArtwork()).draw({
      ...emptyStreet,
      time: { ...emptyStreet.time, hour: 22 },
      character: {
        ...emptyStreet.character,
        x,
        activity: {
          kind: "inside",
          elapsedMs: 0,
          durationMs: 1000,
          place: "allNightStore",
          traded: false,
          refusal: null,
        },
      },
    });
    const used = new Set(recording.picture().split(","));
    expect([...used].filter((colour) => !colours.has(colour))).toEqual([]);
  });

  it("goes back to the colours of the day on the same canvas", () => {
    const { surface, at } = recordingSurface();
    const view = createStreetView(surface, testConfig, realArtwork());
    const state = startGame(testConfig, seededRandom());
    view.draw({ ...state, time: { ...state.time, hour: 6 } });
    expect(at(0, 0)).toBe(NIGHT_SKY);
    view.draw(state);
    expect(at(0, 0)).toBe(SKY);
  });

  /** Draws one item at a way from the character and returns its pixels as "x,y" from its middle. */
  function drawItem(kind: ItemKind, x: number, itemX: number): string[] {
    const { surface, at } = recordingSurface();
    const state = startGame(testConfig, seededRandom());
    createStreetView(surface, testConfig, realArtwork()).draw({
      ...state,
      items: [{ id: 1, kind, x: itemX }],
      character: { ...state.character, x },
    });
    const road = clipOfFile("street/road");
    const pixels: string[] = [];
    // Nothing else lies on the road.
    for (let py = 147; py < VIEW_HEIGHT; py++) {
      for (let px = 0; px < VIEW_WIDTH; px++) {
        if (at(px, py) !== road.at(px % road.width, py - 145)) {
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

  it("shows an open, lit doorway and closed doors elsewhere", () => {
    // Beside each door, so that the character does not cover it.
    const doorOf = (x: number) => doorAt(draw(x + 60), middle - 72);
    expect(doorOf(914)).toBe("open");
    // The shop with the tools cannot be entered.
    expect(doorOf(4894)).toBe("closed");
  });

  /** Each city with its position on the line. */
  const places = cities.map((city, index) => ({
    ...city,
    /** The length of the open land on its left. */
    landBefore:
      cities[(index + cities.length - 1) % cities.length].openLand.length,
    start: cities
      .slice(0, index)
      .reduce((sum, { length, openLand }) => sum + length + openLand.length, 0),
  }));

  it.each(places)(
    "draws both edges of $name",
    ({ start, length, buildings, landBefore }) => {
      const row = GROUND_Y - 3;
      const first = buildings[0];
      const last = buildings[buildings.length - 1];
      // The character stands beside the edge and does not cover it.
      const left = draw(start + 50);
      expect(left.at(middle - 53, GROUND_Y - 1)).toBe(grassAt(landBefore - 3));
      expect(left.at(middle - 47, row)).toBe(wallOf(first.id, 3));
      const right = draw(start + length - 50);
      expect(right.at(middle + 47, row)).toBe(wallOf(last.id, -3));
      expect(right.at(middle + 53, GROUND_Y - 1)).toBe(grassAt(3));
    },
  );

  it("draws the front of every building", () => {
    const { surface, at } = recordingSurface();
    const view = createStreetView(surface, testConfig, realArtwork());
    const state = startGame(testConfig, seededRandom());
    for (const { start, buildings } of places) {
      for (const { id, x } of buildings) {
        const character = { ...state.character, x: start + x + 50 };
        view.draw({ ...state, character });
        expect(at(middle - 47, GROUND_Y - 3), id).toBe(wallOf(id, 3));
      }
    }
  });

  it.each(
    places.flatMap(({ start, length, openLand }) =>
      openLand.signs.map((sign) => ({ ...sign, x: start + length + sign.x })),
    ),
  )("draws the sign between $left and $right at $x", ({ x, left, right }) => {
    const recording = draw(x);
    const line = (top: number) =>
      readText(recording, {
        left: middle - 60,
        right: middle + 60,
        top,
        bottom: top + 14,
      });
    expect(line(GROUND_Y - 70)).toBe(`← ${left.toUpperCase()}`);
    expect(line(GROUND_Y - 56)).toBe(`${right.toUpperCase()} →`);
  });

  const stations = places.map(({ name, start, station }) => ({
    ...station,
    name,
    start: start + station.x,
  }));

  /** The text inside an area; x is from the middle of the picture. */
  function textIn(
    recording: ReturnType<typeof draw>,
    isDay: boolean,
    {
      x,
      width,
      ...rows
    }: { x: number; width: number } & Omit<Area, "left" | "right">,
  ): string {
    const left = middle + x;
    return readText(recording, { left, right: left + width, ...rows }, isDay);
  }

  const TIMES = [
    { hour: 12, isDay: true },
    { hour: 22, isDay: false },
  ];

  it.each(
    stations.flatMap((station) =>
      TIMES.map((time) => ({ ...station, ...time })),
    ),
  )(
    "draws the station in $name at $hour o'clock",
    ({ name, start, window, doors, hour, isDay }) => {
      for (const { to, x, width } of doors) {
        const label = to.replace(" City", "").toUpperCase();
        // The character stands beside the door and does not cover it.
        const recording = draw(start + x + width + 10, {}, hour);
        const left = -width - 10;
        const file = to === name ? "street/doors" : "street/stairs";
        const door = clipOfFile(file, isDay);
        expect(
          differences(recording, door, middle + left, GROUND_Y - 44),
          to,
        ).toEqual([]);
        expect(
          textIn(recording, isDay, {
            x: left - 9,
            width: width + 18,
            top: GROUND_Y - 62,
            bottom: GROUND_Y - 44,
          }),
          to,
        ).toBe(label);
      }

      const recording = draw(start + window.x + window.width + 20, {}, hour);
      const left = -window.width - 20;
      const glass = recording.at(middle + left + 10, GROUND_Y - 36);
      const file = clipOfFile("street/station", isDay);
      expect(glass).toBe(file.at(window.x + 10, file.height - 36));
      // Unlike a doorway it does not reach the ground.
      expect(recording.at(middle + left + 10, GROUND_Y - 1)).not.toBe(glass);
      expect(
        textIn(recording, isDay, {
          x: left,
          width: window.width,
          top: GROUND_Y - 78,
          bottom: GROUND_Y - 62,
        }),
      ).toBe("TICKET");
      expect(
        textIn(recording, isDay, {
          x: left,
          width: window.width,
          top: GROUND_Y - 62,
          bottom: GROUND_Y - 46,
        }),
      ).toBe("$1.50");

      const middleOfDoors = draw(start + 96, {}, hour);
      expect(
        textIn(middleOfDoors, isDay, {
          x: -60,
          width: 120,
          top: GROUND_Y - 86,
          bottom: GROUND_Y - 66,
        }),
      ).toBe("SUBWAY");
      // The board is two pixels larger than its text on each side: SUBWAY is 46 wide.
      const column = (name: number) =>
        clipOfFile("street/board", isDay, name, 1);
      const y = GROUND_Y - 84 + 2;
      expect(middleOfDoors.at(middle - 25, y)).toBe(column(0).at(0, 0));
      expect(middleOfDoors.at(middle + 24, y)).toBe(column(2).at(1, 0));
      for (const x of [-26, 25]) {
        // 96 is the middle of the doors.
        expect(middleOfDoors.at(middle + x, y)).toBe(
          file.at(96 + x, y - GROUND_Y + file.height),
        );
      }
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
  ): string[] {
    // Nobody stands before the front while the character is inside.
    const activity = {
      kind: "inside",
      elapsedMs: 0,
      durationMs: 1000,
      place,
      traded: false,
      refusal: null,
    } as const;
    const recording = draw(x + width / 2, { activity }, hour, config, player);
    // The motel is wider than the picture.
    const seen = Math.min(width, VIEW_WIDTH);
    const isDay = hour === 12;
    return [
      [GROUND_Y - 80, GROUND_Y - 66],
      [GROUND_Y - 42, GROUND_Y - 28],
      [GROUND_Y - 27, GROUND_Y - 12],
    ]
      .map(([top, bottom]) =>
        textIn(recording, isDay, { x: -seen / 2, width: seen, top, bottom }),
      )
      .filter((text) => text !== "");
  }

  it.each(shops.flatMap((shop) => [12, 22].map((hour) => ({ ...shop, hour }))))(
    "shows the boards of $id in $name at $hour o'clock",
    ({ hour, ...shop }) => {
      expect(boardsOfShop(shop, hour)).toEqual(boards[shop.place]);
    },
  );

  it("shows the whole boards of a house to whoever stands at its door", () => {
    const beds = ["hostel", "westRooms", "westFlat", "eastRooms", "northLoft"];
    for (const { id, x, width, place } of shops) {
      if (beds.includes(place)) {
        const recording = draw(x + width - 26);
        const offer = textIn(recording, true, {
          x: -middle,
          width: middle,
          top: GROUND_Y - 42,
          bottom: GROUND_Y - 28,
        });
        expect(offer, id).toEqual(boards[place][1]);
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
    expect(first).toEqual(expected);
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
    expect(offers("foodShop")).toEqual(["BOTTLES $999.99", "SNACK $999.99"]);
    expect(offers("bar")).toEqual(["DRINK $999.99"]);
    expect(offers("barber")).toEqual(["HAIRCUT $999.99"]);
    expect(offers("butcher")).toEqual(["99 BONES $999.99"]);
    expect(offers("junkyard")).toEqual(["BONE FOR 99 BOTTLES"]);
    expect(offers("hostel")).toEqual(["NIGHT $999.99"]);
    expect(offers("westRooms")).toEqual(["WEEK $999.99"]);
    expect(offers("pawnShop")).toEqual(["WE BUY TICKETS", "$999.99 EACH"]);
  });

  it.each(
    (["westRooms", "westFlat", "eastRooms", "northLoft"] as const).flatMap(
      (room) => [12, 22].map((hour) => ({ room, hour })),
    ),
  )("shows the nights left in the $room at $hour o'clock", ({ room, hour }) => {
    // It is day 1.
    const until = (day: number) =>
      boardsOf(room, hour, testConfig, { roomUntilDay: { [room]: day } });
    expect(until(8)).toEqual(["24 HOURS", "YOUR ROOM", "7 NIGHTS"]);
    expect(until(2)).toEqual(["24 HOURS", "YOUR ROOM", "1 NIGHT"]);
    expect(until(1)).toEqual(boards[room]);
    const other = room === "westRooms" ? "westFlat" : "westRooms";
    expect(
      boardsOf(other, hour, testConfig, { roomUntilDay: { [room]: 8 } }),
    ).toEqual(boards[other]);
  });

  it("writes a single bone and bottle", () => {
    const { butcher, junkyard } = testConfig;
    const config = {
      ...testConfig,
      butcher: { ...butcher, bones: 1 },
      junkyard: { ...junkyard, bottles: 1 },
    };
    const offer = (place: PlaceKind) => boardsOf(place, 12, config)[1];
    expect(offer("butcher")).toBe("1 BONE $1.40");
    expect(offer("junkyard")).toBe("BONE FOR 1 BOTTLE");
  });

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
      refusal: null,
    });
    const times = Array.from({ length: 10 }, (_, i) => i * 100);

    it.each(TIMES)("has a dog at $hour o'clock", ({ hour, isDay }) => {
      const fence = clipOfFile("fronts/junkyard", isDay);
      const dogs = ["shut", "open", "bone"].map((name, column) => ({
        name,
        clip: clipOfFile("street/dog", isDay, column),
      }));
      /** The clip of the dog that is seen, undefined without a dog. */
      const see = (activity: Activity) => {
        const recording = draw(door, { activity }, hour);
        const left = middle + x - door + 226 - 17;
        const top = GROUND_Y - fence.height - 20;
        return dogs.find(
          ({ clip }) => differences(recording, clip, left, top).length === 0,
        )?.name;
      };
      // Neither before nor after a visit, nor while somebody is in another place.
      for (const activity of [
        { kind: "standing" },
        { kind: "walking" },
        { ...entering(0), place: "foodShop" },
        { ...inside(0, false), place: "foodShop" },
      ] as Activity[]) {
        expect(see(activity)).toBeUndefined();
      }

      const barking = [0, 100, 200, 300, 400, 500, 600, 700, 800, 900].map(
        (ms) => (ms % 500 < 250 ? "open" : "shut"),
      );
      expect(times.map((ms) => see(entering(ms)))).toEqual(barking);
      expect(times.map((ms) => see(inside(ms, false)))).toEqual(barking);
      expect(new Set(times.map((ms) => see(inside(ms, true))))).toEqual(
        new Set(["bone"]),
      );
    });

    it("has a gate that is open or closed", () => {
      const junkyard = { opensAt: 9, closesAt: 22, openDays: 7 };
      const gateAt = (hour: number) => {
        const config = {
          ...testConfig,
          junkyard: { ...testConfig.junkyard, ...junkyard },
        };
        const recording = draw(door + 40, {}, hour, config);
        return doorAt(recording, middle - 52, hour < 20);
      };
      expect([8, 9, 21, 22].map(gateAt)).toEqual([
        "closed",
        "open",
        "open",
        "closed",
      ]);
    });
  });

  it("closes the doorway of a shop at its closing time", () => {
    const doorOf = (hour: number, kind: PlaceKind) => {
      const [{ x, width }] = shops.filter(({ place }) => place === kind);
      // Beside the door, so that the character does not cover it.
      const recording = draw(x + width + 20, {}, hour);
      return doorAt(recording, middle - 58, hour < 20);
    };
    expect([8, 9, 16, 17].map((hour) => doorOf(hour, "foodShop"))).toEqual([
      "closed",
      "open",
      "open",
      "closed",
    ]);
    // The snack bar closes at night.
    expect([21, 22].map((hour) => doorOf(hour, "snackBar"))).toEqual([
      "open",
      "closed",
    ]);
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
    const price = textIn(recording, true, {
      x: -window.width - 20,
      width: window.width,
      top: GROUND_Y - 62,
      bottom: GROUND_Y - 46,
    });
    expect(price).toEqual(expected);
  });

  it("shows the street until the character is in at a door of the station", () => {
    const x = stations[0].start + stations[0].doors[3].x + 12;
    const activity = {
      kind: "boarding",
      elapsedMs: 990,
      durationMs: 1000,
      to: "West City",
    } as const;
    const recording = draw(x, { activity });
    expect(recording.at(0, 0)).toBe(SKY);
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
