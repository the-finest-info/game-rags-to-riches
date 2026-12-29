/** The content of the map: what stands where. All names are made up for this project. */

export type CityName = "South City" | "West City" | "East City" | "North City";

export interface Building<Id extends string = BuildingId> {
  readonly id: Id;
  /** From the start of the city. */
  readonly x: number;
  readonly width: number;
  /** Only a building that can be entered has one; x is from the start of the building. */
  readonly doorway?: { readonly x: number; readonly width: number };
}

export interface Sign {
  /** Middle of the sign, from the start of the open land. */
  readonly x: number;
  /** The cities to which it points. */
  readonly left: CityName;
  readonly right: CityName;
}

export interface OpenLand {
  readonly length: number;
  readonly signs: readonly Sign[];
}

export interface City {
  readonly name: CityName;
  readonly length: number;
  readonly buildings: readonly Building[];
  /** To the right of the city. */
  readonly openLand: OpenLand;
}

const southBuildings = [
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
] as const satisfies readonly Building<string>[];

const westBuildings = [
  { id: "petrol", x: 0, width: 320 },
  { id: "burgers", x: 320, width: 200 },
  { id: "brownFlats", x: 520, width: 260 },
  { id: "barber", x: 780, width: 180 },
  { id: "records", x: 960, width: 200 },
  { id: "cinema", x: 1160, width: 320 },
  { id: "noodles", x: 1540, width: 180 },
  { id: "motel", x: 1720, width: 340 },
  { id: "toys", x: 2060, width: 180 },
  { id: "whiteFlats", x: 2240, width: 260 },
  { id: "arcade", x: 2500, width: 240 },
  { id: "tiles", x: 2740, width: 200 },
  { id: "gym", x: 3000, width: 240 },
  { id: "dryCleaner", x: 3240, width: 240 },
  { id: "carpets", x: 3480, width: 220 },
  { id: "pets", x: 3700, width: 180 },
  { id: "danceHall", x: 3880, width: 320 },
  { id: "sandFlats", x: 4200, width: 260 },
  { id: "keys", x: 4460, width: 180 },
] as const satisfies readonly Building<string>[];

const eastBuildings = [
  { id: "school", x: 0, width: 400 },
  { id: "bikes", x: 400, width: 180 },
  { id: "library", x: 580, width: 320 },
  { id: "copies", x: 980, width: 180 },
  { id: "dorms", x: 1160, width: 300 },
  { id: "snacks", x: 1460, width: 200 },
  { id: "laboratory", x: 1740, width: 300 },
  { id: "maps", x: 2040, width: 160 },
  { id: "museum", x: 2200, width: 360 },
  { id: "paper", x: 2560, width: 180 },
  { id: "theatre", x: 2820, width: 320 },
  { id: "brickFlats", x: 3140, width: 260 },
  { id: "glasses", x: 3400, width: 180 },
  { id: "music", x: 3640, width: 200 },
  { id: "sportsHall", x: 3840, width: 340 },
  { id: "teaRoom", x: 4180, width: 200 },
  { id: "yellowFlats", x: 4380, width: 260 },
] as const satisfies readonly Building<string>[];

const northBuildings = [
  { id: "tower", x: 0, width: 300 },
  { id: "insurance", x: 300, width: 300 },
  { id: "travel", x: 600, width: 200 },
  { id: "printers", x: 880, width: 220 },
  { id: "cityHall", x: 1100, width: 380 },
  { id: "tobacco", x: 1480, width: 160 },
  { id: "steel", x: 1720, width: 320 },
  { id: "furs", x: 2040, width: 180 },
  { id: "news", x: 2220, width: 280 },
  { id: "watches", x: 2500, width: 180 },
  { id: "glassTower", x: 2740, width: 260 },
  { id: "shipping", x: 3000, width: 300 },
  { id: "gallery", x: 3300, width: 220 },
  { id: "lawyers", x: 3580, width: 260 },
  { id: "dentist", x: 3840, width: 180 },
  { id: "stoneFlats", x: 4020, width: 280 },
  { id: "tradeHall", x: 4300, width: 340 },
] as const satisfies readonly Building<string>[];

export type BuildingId = (
  | typeof southBuildings
  | typeof westBuildings
  | typeof eastBuildings
  | typeof northBuildings
)[number]["id"];

/** Open land with a sign near either end. */
function openLand(left: CityName, right: CityName): OpenLand {
  return {
    length: 480,
    signs: [
      { x: 100, left, right },
      { x: 380, left, right },
    ],
  };
}

const LENGTH = 4640;

/** The cities from left to right, each followed by its open land. */
export const cities: readonly [City, City, City, City] = [
  {
    name: "South City",
    length: LENGTH,
    buildings: southBuildings,
    openLand: openLand("South City", "West City"),
  },
  {
    name: "West City",
    length: LENGTH,
    buildings: westBuildings,
    openLand: openLand("West City", "East City"),
  },
  {
    name: "East City",
    length: LENGTH,
    buildings: eastBuildings,
    openLand: openLand("East City", "North City"),
  },
  {
    name: "North City",
    length: LENGTH,
    buildings: northBuildings,
    openLand: openLand("North City", "South City"),
  },
];
