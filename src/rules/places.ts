import type { Config } from "../config/config";
import type { DoorwayKind, JobPlace } from "./cities";
import { hoursBetween, MORNING, type TimeState, weekday } from "./time";

export interface OpeningHours {
  readonly opensAt: number;
  readonly closesAt: number;
  /** From Monday on. */
  readonly openDays: number;
}

export function isJobPlace(place: DoorwayKind): place is JobPlace {
  switch (place) {
    case "petrol":
    case "carpets":
    case "danceHall":
    case "library":
    case "theatre":
      return true;
    default:
      return false;
  }
}

/** The hours of a place; at a place of work those in which its job can be begun. */
export function openingHours(place: DoorwayKind, config: Config): OpeningHours {
  return isJobPlace(place) ? config[config.workplaces[place]] : config[place];
}

/** Whether the character can go in; the open days are counted by the day on which a place opened. */
export function isOpen(
  place: DoorwayKind,
  { day, hour }: TimeState,
  config: Config,
): boolean {
  const { opensAt, closesAt, openDays } = openingHours(place, config);
  if (opensAt === closesAt) {
    return weekday(day) < openDays;
  }
  const sinceOpening = hoursBetween(opensAt, hour);
  const openedToday = sinceOpening <= hoursBetween(MORNING, hour);
  return (
    sinceOpening < hoursBetween(opensAt, closesAt) &&
    weekday(openedToday ? day : day - 1) < openDays
  );
}
