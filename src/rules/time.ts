import type { Config } from "../config/config";
import { payInterest } from "./bank";
import { passCareerHour } from "./career";
import type { GameState, Random } from "./game";
import { placeItems } from "./items";
import { passSchoolHour } from "./school";
import { isWon, runDown } from "./survival";

export interface TimeState {
  /** 1 on the first day. */
  readonly day: number;
  /** 0 to 23. */
  readonly hour: number;
  /** Real time spent in this hour. */
  readonly elapsedMs: number;
  /** Real time since the start of the game, without sleep; for animations. */
  readonly playedMs: number;
}

/** A day begins at this hour. */
export const MORNING = 7;
const EVENING = 20;

export function startTime(): TimeState {
  return { day: 1, hour: MORNING, elapsedMs: 0, playedMs: 0 };
}

export function isDaytime(hour: number): boolean {
  return hour >= MORNING && hour < EVENING;
}

/** How many hours after the first one the second one comes, 0 to 23. */
export function hoursBetween(from: number, to: number): number {
  return (to - from + 24) % 24;
}

/** The real time that an hour of the game lasts. */
export function hourMs(hour: number, { time }: Config): number {
  const seconds = isDaytime(hour)
    ? time.daytimeHourSeconds
    : time.nightHourSeconds;
  return seconds * 1000;
}

/** The day of the week, 0 for Monday to 6 for Sunday; day 1 is a Monday. */
export function weekday(day: number): number {
  return (day + 6) % 7;
}

/** As weekday returns them. */
export const MONDAY = 0;
export const FRIDAY = 4;

/** The hour at which a day at school or at work ends. */
export function endHour({
  startsAt,
  hours,
}: {
  readonly startsAt: number;
  readonly hours: number;
}): number {
  return (startsAt + hours) % 24;
}

/** The only place where an hour changes, with all that happens at an hour. */
function passHour(state: GameState, config: Config, random: Random): GameState {
  const later = changeHour(state, config, random);
  const worked = passCareerHour(passSchoolHour(later, config), config);
  return payInterest(worked, config);
}

/** A new day begins at 7 am and brings new items. */
function changeHour(
  state: GameState,
  config: Config,
  random: Random,
): GameState {
  const { time } = state;
  const next = (time.hour + 1) % 24;
  if (next !== MORNING) {
    return { ...state, time: { ...time, hour: next } };
  }
  const morning = {
    ...state,
    time: { ...time, day: time.day + 1, hour: next },
  };
  return placeItems(morning, config, random);
}

export function stepTime(
  state: GameState,
  config: Config,
  random: Random,
  stepMs: number,
): GameState {
  const playedMs = state.time.playedMs + stepMs;
  let now: GameState = { ...state, time: { ...state.time, playedMs } };
  let msLeft = stepMs;
  // A step can pass several hours, each with a length of its own.
  while (msLeft > 0) {
    const { time, player } = now;
    const length = hourMs(time.hour, config);
    const ms = Math.min(msLeft, length - time.elapsedMs);
    const isFull = ms === length - time.elapsedMs;
    now = {
      ...now,
      time: { ...time, elapsedMs: isFull ? 0 : time.elapsedMs + ms },
      player: runDown(player, ms / length, config),
    };
    if (isFull) {
      now = passHour(now, config, random);
      if (isWon(now, config)) {
        return now;
      }
    }
    msLeft -= ms;
  }
  return now;
}

/** Less than this part of an hour is only a rounding error. */
const NO_TIME = 1e-9;

/** Lets hours of the game, also parts of them, pass at once; changes no value of the player. */
export function skipHours(
  state: GameState,
  hours: number,
  config: Config,
  random: Random,
): GameState {
  const { hour, elapsedMs } = state.time;
  if (hours === 0) {
    return state;
  }
  // The passed part of the hour stays the same part, however long the last hour is.
  let left = elapsedMs / hourMs(hour, config) + hours;
  let now = state;
  while (left > 1 - NO_TIME) {
    now = passHour(now, config, random);
    left -= 1;
  }
  const passed = left < NO_TIME ? 0 : left * hourMs(now.time.hour, config);
  return { ...now, time: { ...now.time, elapsedMs: passed } };
}

/** How long it takes until an hour begins, in hours of the game and parts of them, up to a whole day. */
export function hoursUntil(
  { hour, elapsedMs }: TimeState,
  target: number,
  config: Config,
): number {
  const passed = elapsedMs / hourMs(hour, config);
  return (hoursBetween(hour, target) || 24) - passed;
}

/** How long a night still lasts, in hours of the game and parts of them; 0 when it is over. */
export function hoursUntilMorning(
  { hour, elapsedMs }: TimeState,
  config: Config,
): number {
  const passed = elapsedMs / hourMs(hour, config);
  return Math.max(hoursBetween(hour, MORNING) - passed, 0);
}

/** Lets a night pass at once, with all that its hours bring. */
export function skipToMorning(
  state: GameState,
  config: Config,
  random: Random,
): GameState {
  let now = { ...state, time: { ...state.time, elapsedMs: 0 } };
  while (now.time.hour !== MORNING) {
    now = passHour(now, config, random);
  }
  return now;
}
