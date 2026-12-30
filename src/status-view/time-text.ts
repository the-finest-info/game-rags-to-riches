import { type TimeState, weekday } from "../rules/time";

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

/** E.g. "Day 1, Monday". */
export function dayText({ day }: TimeState): string {
  return `Day ${day}, ${WEEKDAYS[weekday(day)]}`;
}

/** The full hour, e.g. "7:00 am". */
export function clockText({ hour }: TimeState): string {
  return `${hour % 12 || 12}:00 ${hour < 12 ? "am" : "pm"}`;
}

/** E.g. "1 day" or "2 days". */
export function daysText(count: number): string {
  return `${count} ${count === 1 ? "day" : "days"}`;
}
