import type { Config } from "../config/config";

export interface TimeState {
  /** 1 on the first day. */
  readonly day: number;
  /** 0 to 23. */
  readonly hour: number;
  /** Real time spent in this hour. */
  readonly elapsedMs: number;
}

const MORNING = 7;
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

/** The only place where an hour changes; a new day begins at 7 am. */
function passHour({ day, hour, elapsedMs }: TimeState): TimeState {
  const next = (hour + 1) % 24;
  return { day: next === MORNING ? day + 1 : day, hour: next, elapsedMs };
}

export function stepTime(
  time: TimeState,
  config: Config,
  stepMs: number,
): TimeState {
  let now = { ...time, elapsedMs: time.elapsedMs + stepMs };
  // A step can pass several hours, each with a length of its own.
  let length = hourMs(now.hour, config);
  while (now.elapsedMs >= length) {
    now = passHour({ ...now, elapsedMs: now.elapsedMs - length });
    length = hourMs(now.hour, config);
  }
  return now;
}
