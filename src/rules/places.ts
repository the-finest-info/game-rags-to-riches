import type { Config } from "../config/config";
import type { CareerJob, DoorwayKind, JobPlace, SchoolKind } from "./cities";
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

export function isSchool(name: string): name is SchoolKind {
  return name === "highSchool" || name === "college";
}

export function isCareerJob(name: string): name is CareerJob {
  switch (name) {
    case "packer":
    case "clerk":
    case "manager":
    case "director":
      return true;
    default:
      return false;
  }
}

/** On working days, as long as the player is on time. */
function onTime(startsAt: number, onTimeHours: number): OpeningHours {
  return {
    opensAt: startsAt,
    closesAt: (startsAt + onTimeHours) % 24,
    openDays: 5,
  };
}

/** The hours of a place; at a place of an irregular job those in which it can be begun, at a school or a regular job those in which the player is on time. */
export function openingHours(place: DoorwayKind, config: Config): OpeningHours {
  if (isJobPlace(place)) {
    return config[config.workplaces[place]];
  }
  if (isSchool(place)) {
    return onTime(config[place].startsAt, config[place].onTimeHours);
  }
  if (isCareerJob(place)) {
    return onTime(config[place].startsAt, config.regularWork.onTimeHours);
  }
  return config[place];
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
