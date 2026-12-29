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

export interface Station {
  /** From the start of the city; doors and window are from the start of the station. */
  readonly x: number;
  readonly width: number;
  /** One for each city, also a closed one for the city of the station. */
  readonly doors: readonly {
    readonly to: CityName;
    readonly x: number;
    readonly width: number;
  }[];
  /** Where tickets are sold. */
  readonly window: { readonly x: number; readonly width: number };
}

export interface City {
  readonly name: CityName;
  readonly length: number;
  readonly buildings: readonly Building[];
  readonly station: Station;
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
  { id: "hardware", x: 1280, width: 220 },
  { id: "cafe", x: 1500, width: 200 },
  { id: "greenFlats", x: 1700, width: 260 },
  { id: "tailor", x: 1960, width: 160 },
  { id: "pharmacy", x: 2120, width: 200 },
  { id: "garage", x: 2320, width: 300 },
  { id: "fishmonger", x: 2700, width: 180 },
  { id: "redFlats", x: 2880, width: 260 },
  { id: "books", x: 3140, width: 180 },
  { id: "clinic", x: 3320, width: 240 },
  { id: "radios", x: 3560, width: 180 },
  { id: "florist", x: 3740, width: 160 },
  { id: "depot", x: 3960, width: 320 },
  { id: "shoes", x: 4280, width: 160 },
  { id: "greyFlats", x: 4440, width: 260 },
  { id: "grocer", x: 4700, width: 220 },
] as const satisfies readonly Building<string>[];

const westBuildings = [
  { id: "petrol", x: 0, width: 320 },
  { id: "burgers", x: 320, width: 200 },
  { id: "brownFlats", x: 520, width: 260 },
  { id: "barber", x: 780, width: 180 },
  { id: "records", x: 960, width: 200 },
  { id: "cinema", x: 1160, width: 320 },
  { id: "noodles", x: 1820, width: 180 },
  { id: "motel", x: 2000, width: 340 },
  { id: "toys", x: 2340, width: 180 },
  { id: "whiteFlats", x: 2520, width: 260 },
  { id: "arcade", x: 2780, width: 240 },
  { id: "tiles", x: 3020, width: 200 },
  { id: "gym", x: 3280, width: 240 },
  { id: "dryCleaner", x: 3520, width: 240 },
  { id: "carpets", x: 3760, width: 220 },
  { id: "pets", x: 3980, width: 180 },
  { id: "danceHall", x: 4160, width: 320 },
  { id: "sandFlats", x: 4480, width: 260 },
  { id: "keys", x: 4740, width: 180 },
] as const satisfies readonly Building<string>[];

const eastBuildings = [
  { id: "school", x: 0, width: 400 },
  { id: "bikes", x: 400, width: 180 },
  { id: "library", x: 580, width: 320 },
  { id: "copies", x: 1260, width: 180 },
  { id: "dorms", x: 1440, width: 300 },
  { id: "snacks", x: 1740, width: 200 },
  { id: "laboratory", x: 2020, width: 300 },
  { id: "maps", x: 2320, width: 160 },
  { id: "museum", x: 2480, width: 360 },
  { id: "paper", x: 2840, width: 180 },
  { id: "theatre", x: 3100, width: 320 },
  { id: "brickFlats", x: 3420, width: 260 },
  { id: "glasses", x: 3680, width: 180 },
  { id: "music", x: 3920, width: 200 },
  { id: "sportsHall", x: 4120, width: 340 },
  { id: "teaRoom", x: 4460, width: 200 },
  { id: "yellowFlats", x: 4660, width: 260 },
] as const satisfies readonly Building<string>[];

const northBuildings = [
  { id: "tower", x: 0, width: 300 },
  { id: "insurance", x: 300, width: 300 },
  { id: "travel", x: 600, width: 200 },
  { id: "printers", x: 1160, width: 220 },
  { id: "cityHall", x: 1380, width: 380 },
  { id: "tobacco", x: 1760, width: 160 },
  { id: "steel", x: 2000, width: 320 },
  { id: "furs", x: 2320, width: 180 },
  { id: "news", x: 2500, width: 280 },
  { id: "watches", x: 2780, width: 180 },
  { id: "glassTower", x: 3020, width: 260 },
  { id: "shipping", x: 3280, width: 300 },
  { id: "gallery", x: 3580, width: 220 },
  { id: "lawyers", x: 3860, width: 260 },
  { id: "dentist", x: 4120, width: 180 },
  { id: "stoneFlats", x: 4300, width: 280 },
  { id: "tradeHall", x: 4580, width: 340 },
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

/** All stations look the same. */
function station(x: number): Station {
  const names = ["North City", "East City", "South City", "West City"] as const;
  return {
    x,
    width: 264,
    doors: names.map((to, index) => ({ to, x: 18 + 44 * index, width: 24 })),
    window: { x: 188, width: 64 },
  };
}

const LENGTH = 4920;

/** The cities from left to right, each followed by its open land. */
export const cities: readonly [City, City, City, City] = [
  {
    name: "South City",
    length: LENGTH,
    buildings: southBuildings,
    station: station(960),
    openLand: openLand("South City", "West City"),
  },
  {
    name: "West City",
    length: LENGTH,
    buildings: westBuildings,
    station: station(1500),
    openLand: openLand("West City", "East City"),
  },
  {
    name: "East City",
    length: LENGTH,
    buildings: eastBuildings,
    station: station(920),
    openLand: openLand("East City", "North City"),
  },
  {
    name: "North City",
    length: LENGTH,
    buildings: northBuildings,
    station: station(820),
    openLand: openLand("North City", "South City"),
  },
];
