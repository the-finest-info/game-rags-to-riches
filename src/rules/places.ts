import type { Config } from "../config/config";
import type { PlaceKind } from "./cities";
import { hoursBetween, MORNING, type TimeState, weekday } from "./time";

/** Whether the character can go in; the open days are counted by the day on which a place opened. */
export function isOpen(
  place: PlaceKind,
  { day, hour }: TimeState,
  config: Config,
): boolean {
  const { opensAt, closesAt, openDays } = config[place];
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
