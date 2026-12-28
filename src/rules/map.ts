/** Width of the visible part of the street in pixels. */
export const VIEW_WIDTH = 320;

export type BuildingId =
  | "warehouse"
  | "bakery"
  | "blueFlats"
  | "laundry"
  | "hardware"
  | "cafe"
  | "greenFlats"
  | "tailor"
  | "pharmacy"
  | "garage"
  | "fishmonger"
  | "redFlats"
  | "books"
  | "clinic"
  | "radios"
  | "florist"
  | "depot"
  | "shoes"
  | "greyFlats"
  | "grocer";

export interface Building {
  readonly id: BuildingId;
  /** From the start of the city. */
  readonly x: number;
  readonly width: number;
  /** Only a building that can be entered has one; x is from the start of the building. */
  readonly doorway?: { readonly x: number; readonly width: number };
}

export interface OpenLand {
  readonly length: number;
}

export interface City {
  readonly name: "South City";
  readonly length: number;
  readonly buildings: readonly Building[];
  /** To the right of the city. */
  readonly openLand: OpenLand;
}

const southCity: City = {
  name: "South City",
  length: 4640,
  buildings: [
    { id: "warehouse", x: 0, width: 320 },
    { id: "bakery", x: 320, width: 200 },
    {
      id: "blueFlats",
      x: 520,
      width: 240,
      doorway: { x: 202, width: 24 },
    },
    { id: "laundry", x: 760, width: 180 },
    { id: "hardware", x: 1000, width: 220 },
    { id: "cafe", x: 1220, width: 200 },
    { id: "greenFlats", x: 1420, width: 260 },
    { id: "tailor", x: 1680, width: 160 },
    { id: "pharmacy", x: 1840, width: 200 },
    { id: "garage", x: 2040, width: 300 },
    { id: "fishmonger", x: 2420, width: 180 },
    { id: "redFlats", x: 2600, width: 260 },
    { id: "books", x: 2860, width: 180 },
    { id: "clinic", x: 3040, width: 240 },
    { id: "radios", x: 3280, width: 180 },
    { id: "florist", x: 3460, width: 160 },
    { id: "depot", x: 3680, width: 320 },
    { id: "shoes", x: 4000, width: 160 },
    { id: "greyFlats", x: 4160, width: 260 },
    { id: "grocer", x: 4420, width: 220 },
  ],
  openLand: { length: 480 },
};

/** The cities from left to right, each followed by its open land. */
export const cities = [southCity] as const;

/** The street is a closed line: behind its end it begins anew. */
export const LINE_LENGTH = cities.reduce(
  (sum, city) => sum + city.length + city.openLand.length,
  0,
);

/** Where the character starts. */
export const START_X = 800;

/** Brings any number to its position on the line, from 0 up to but not including its length. */
export function wrap(x: number): number {
  return ((x % LINE_LENGTH) + LINE_LENGTH) % LINE_LENGTH;
}

/** The shorter way between two positions, positive to the right. */
export function distance(from: number, to: number): number {
  const right = wrap(to - from);
  return right < LINE_LENGTH / 2 ? right : right - LINE_LENGTH;
}

/** The city at a position, or nothing on open land. */
export function cityAt(x: number): City | undefined {
  let offset = wrap(x);
  for (const city of cities) {
    if (offset < 0) {
      break;
    }
    if (offset < city.length) {
      return city;
    }
    offset -= city.length + city.openLand.length;
  }
  return undefined;
}

export interface DoorwayAt {
  readonly buildingId: BuildingId;
  /** Middle of the doorway on the line. */
  readonly middle: number;
}

/** The doorway that covers a position, if there is one. */
export function doorwayAt(x: number): DoorwayAt | undefined {
  const position = wrap(x);
  let cityStart = 0;
  for (const city of cities) {
    for (const { id, x: buildingX, doorway } of city.buildings) {
      if (doorway) {
        const start = cityStart + buildingX + doorway.x;
        if (position >= start && position < start + doorway.width) {
          return { buildingId: id, middle: start + doorway.width / 2 };
        }
      }
    }
    cityStart += city.length + city.openLand.length;
  }
  return undefined;
}
