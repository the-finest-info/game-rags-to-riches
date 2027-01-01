import {
  type BuildingId,
  CELL_X,
  cities,
  type City,
  type CityName,
  type DoorwayKind,
  type Station,
} from "./cities";

/** Width of the visible part of the street in pixels. */
export const VIEW_WIDTH = 320;

/** From the character to where an enemy cannot be seen any more. */
export const EDGE = VIEW_WIDTH / 2 + 16;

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
  readonly place: DoorwayKind;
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
          return {
            buildingId: id,
            place: doorway.place,
            middle: start + doorway.width / 2,
          };
        }
      }
    }
    cityStart += city.length + city.openLand.length;
  }
  return undefined;
}

/** Whether the character at x has a part of a building in the picture, whose middle is x, rounded (TS-13.2). */
export function isFrontVisible(id: BuildingId, x: number): boolean {
  const { start, width } = frontAt(id);
  const left = distance(Math.round(x), start);
  return left < VIEW_WIDTH / 2 && left + width > -VIEW_WIDTH / 2;
}

/** Where a building stands on the line. */
function frontAt(id: BuildingId): {
  readonly start: number;
  readonly width: number;
} {
  let start = 0;
  for (const { buildings, length, openLand } of cities) {
    const building = buildings.find((candidate) => candidate.id === id);
    if (building) {
      return { start: start + building.x, width: building.width };
    }
    start += length + openLand.length;
  }
  throw new Error(`there is no building ${id}`);
}

export type StationPlace =
  | { readonly kind: "window" }
  | {
      readonly kind: "door";
      readonly to: CityName;
      /** Middle of the door on the line. */
      readonly middle: number;
    };

/** Where the station of a city begins on the line. */
function stationStart(city: City): number {
  let start = city.station.x;
  for (const { length, openLand } of cities.slice(0, cities.indexOf(city))) {
    start += length + openLand.length;
  }
  return start;
}

/** The ticket window or the open door of a station that covers a position, if there is one. */
export function stationPlaceAt(x: number): StationPlace | undefined {
  const city = cityAt(x);
  if (!city) {
    return undefined;
  }
  const { doors, window } = city.station;
  const start = stationStart(city);
  const offset = wrap(x) - start;
  const isCovered = (part: Station["window"]) =>
    offset >= part.x && offset < part.x + part.width;
  if (isCovered(window)) {
    return { kind: "window" };
  }
  const door = doors.find((part) => part.to !== city.name && isCovered(part));
  return (
    door && {
      kind: "door",
      to: door.to,
      middle: start + door.x + door.width / 2,
    }
  );
}

/** Where a ride to a city ends: the middle of the closed door of its own station. */
export function arrivalAt(name: CityName): number {
  const [city] = cities.filter((candidate) => candidate.name === name);
  const [door] = city.station.doors.filter(({ to }) => to === name);
  return stationStart(city) + door.x + door.width / 2;
}

/** Middle of the cell on the line. */
export const JAIL_X = frontAt("jail").start + CELL_X;
