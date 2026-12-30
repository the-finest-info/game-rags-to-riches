/** The content of the map: what stands where. All names are made up for this project. */

export type CityName = "South City" | "West City" | "East City" | "North City";

/** Houses where a room is rented by the week. */
export type RoomKind = "westRooms" | "westFlat" | "eastRooms" | "northLoft";

/** What a building with a doorway is; each kind has a group of its name in the configuration. */
export type PlaceKind =
  | "allNightStore"
  | "foodShop"
  | "wineShop"
  | "liquorStore"
  | "bar"
  | "snackBar"
  | "allNightSnackBar"
  | "restaurant"
  | "soupKitchen"
  | "pawnShop"
  | "barber"
  | "butcher"
  | "junkyard"
  | "hostel"
  | RoomKind;

/** Where irregular jobs are offered; the configuration says which one. */
export type JobPlace =
  "petrol" | "carpets" | "danceHall" | "library" | "theatre";

export type SchoolKind = "highSchool" | "college";

/** Regular jobs; each has a place of its own. */
export type CareerJob = "packer" | "clerk" | "manager" | "director";

/** What the player finds behind a doorway. */
export type DoorwayKind =
  PlaceKind | JobPlace | SchoolKind | CareerJob | "bank";

export interface Doorway {
  /** From the start of the building. */
  readonly x: number;
  readonly width: number;
  readonly place: DoorwayKind;
}

export interface Building<Id extends string = BuildingId> {
  readonly id: Id;
  /** From the start of the city. */
  readonly x: number;
  readonly width: number;
  /** Only a building that can be entered has one. */
  readonly doorway?: Doorway;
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

/** A building that can be entered; its doorway is where the others have their closed door. */
function place<Id extends string>(
  id: Id,
  x: number,
  width: number,
  kind: DoorwayKind,
) {
  return { id, x, width, doorway: { x: width - 38, width: 24, place: kind } };
}

/** Middle of the cell, from the left end of the jail. */
export const CELL_X = 101;

const southBuildings = [
  place("junkyard", 0, 320, "junkyard"),
  place("butcher", 320, 200, "butcher"),
  place("bakery", 520, 220, "foodShop"),
  place("nightStore", 740, 200, "allNightStore"),
  place("blueFlats", 1280, 220, "hostel"),
  { id: "jail", x: 1500, width: 240 },
  { id: "pharmacy", x: 1740, width: 180 },
  place("cafe", 1920, 200, "restaurant"),
  { id: "garage", x: 2120, width: 300 },
  place("pawnShop", 2420, 200, "pawnShop"),
  { id: "books", x: 2680, width: 180 },
  place("wines", 2860, 200, "wineShop"),
  { id: "clinic", x: 3060, width: 240 },
  place("soupKitchen", 3300, 200, "soupKitchen"),
  { id: "florist", x: 3500, width: 160 },
  place("redFlats", 3660, 260, "hostel"),
  { id: "depot", x: 3920, width: 320 },
  { id: "greyFlats", x: 4240, width: 260 },
  place("cornerStore", 4500, 200, "allNightStore"),
  { id: "hardware", x: 4700, width: 220 },
] as const satisfies readonly Building<string>[];

const westBuildings = [
  place("petrol", 0, 320, "petrol"),
  place("burgers", 320, 200, "snackBar"),
  { id: "brownFlats", x: 520, width: 240 },
  place("barber", 760, 200, "barber"),
  { id: "cinema", x: 960, width: 320 },
  place("liquor", 1280, 200, "liquorStore"),
  place("noodles", 1800, 200, "restaurant"),
  place("highSchool", 2000, 200, "highSchool"),
  place("motel", 2200, 340, "westRooms"),
  { id: "gym", x: 2540, width: 240 },
  place("pawnbroker", 2780, 200, "pawnShop"),
  { id: "dryCleaner", x: 2980, width: 240 },
  place("whiteFlats", 3220, 240, "westFlat"),
  place("carpets", 3460, 220, "carpets"),
  place("hotDogs", 3680, 200, "allNightSnackBar"),
  place("danceHall", 3880, 320, "danceHall"),
  place("owlBar", 4200, 240, "bar"),
  { id: "sandFlats", x: 4440, width: 260 },
  { id: "keys", x: 4740, width: 180 },
] as const satisfies readonly Building<string>[];

const eastBuildings = [
  place("college", 0, 400, "college"),
  place("grill", 400, 200, "restaurant"),
  place("library", 600, 320, "library"),
  { id: "copies", x: 1260, width: 180 },
  place("dorms", 1440, 300, "hostel"),
  { id: "laboratory", x: 1780, width: 300 },
  { id: "museum", x: 2080, width: 320 },
  { id: "paper", x: 2400, width: 180 },
  { id: "bikes", x: 2580, width: 180 },
  place("snacks", 2760, 200, "allNightSnackBar"),
  place("theatre", 2960, 320, "theatre"),
  { id: "glasses", x: 3280, width: 180 },
  { id: "music", x: 3520, width: 200 },
  place("brickFlats", 3720, 260, "eastRooms"),
  { id: "sportsHall", x: 4040, width: 340 },
  { id: "teaRoom", x: 4440, width: 200 },
  { id: "yellowFlats", x: 4660, width: 260 },
] as const satisfies readonly Building<string>[];

const northBuildings = [
  { id: "tower", x: 0, width: 200 },
  place("shipping", 200, 210, "packer"),
  place("insurance", 410, 210, "clerk"),
  place("bank", 620, 200, "bank"),
  place("glassTower", 1090, 200, "director"),
  place("tradeHall", 1290, 200, "manager"),
  place("canteen", 1490, 200, "restaurant"),
  { id: "watches", x: 1690, width: 150 },
  place("stoneFlats", 1840, 280, "northLoft"),
  { id: "furs", x: 2140, width: 180 },
  place("nightDiner", 2360, 200, "allNightSnackBar"),
  { id: "steel", x: 2580, width: 320 },
  { id: "printers", x: 2920, width: 220 },
  { id: "cityHall", x: 3140, width: 380 },
  place("steakHouse", 3560, 200, "restaurant"),
  { id: "gallery", x: 3780, width: 220 },
  { id: "tobacco", x: 4020, width: 160 },
  { id: "news", x: 4200, width: 280 },
  { id: "dentist", x: 4500, width: 180 },
  { id: "lawyers", x: 4700, width: 220 },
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
