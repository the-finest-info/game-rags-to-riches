import type { Config } from "../config/config";
import type { GameState, Random } from "./game";
import { placeItems } from "./items";

export interface TimeState {
  /** 1 on the first day. */
  readonly day: number;
  /** 0 to 23. */
  readonly hour: number;
  /** Real time spent in this hour. */
  readonly elapsedMs: number;
}

/** A day begins at this hour. */
export const MORNING = 7;
const EVENING = 20;

export function startTime(): TimeState {
  return { day: 1, hour: MORNING, elapsedMs: 0 };
}

export function isDaytime(hour: number): boolean {
  return hour >= MORNING && hour < EVENING;
}

function hourMs(hour: number, { time }: Config): number {
  const seconds = isDaytime(hour)
    ? time.daytimeHourSeconds
    : time.nightHourSeconds;
  return seconds * 1000;
}

/** The day of the week, 0 for Monday to 6 for Sunday; day 1 is a Monday. */
export function weekday(day: number): number {
  return (day + 6) % 7;
}

/** The only place where an hour changes; a new day begins at 7 am and brings new items. */
function passHour(state: GameState, config: Config, random: Random): GameState {
  const { day, hour, elapsedMs } = state.time;
  const next = (hour + 1) % 24;
  if (next !== MORNING) {
    return { ...state, time: { day, hour: next, elapsedMs } };
  }
  const morning = { ...state, time: { day: day + 1, hour: next, elapsedMs } };
  return placeItems(morning, config, random);
}

export function stepTime(
  state: GameState,
  config: Config,
  random: Random,
  stepMs: number,
): GameState {
  const spend = (from: GameState, ms: number): GameState => ({
    ...from,
    time: { ...from.time, elapsedMs: from.time.elapsedMs + ms },
  });
  let now = spend(state, stepMs);
  // A step can pass several hours, each with a length of its own.
  let length = hourMs(now.time.hour, config);
  while (now.time.elapsedMs >= length) {
    now = passHour(spend(now, -length), config, random);
    length = hourMs(now.time.hour, config);
  }
  return now;
}
