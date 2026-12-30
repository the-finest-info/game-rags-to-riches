import type { Config } from "../config/config";
import type { SchoolKind } from "./cities";
import type { GameState, PlayerState, Random } from "./game";
import { type Refusal, startWork, work } from "./jobs";
import { tell } from "./news";
import { isOpen } from "./places";
import { isDrunk, isOver } from "./survival";
import { hoursUntil, MORNING, weekday } from "./time";
import { goInside } from "./trades";

export interface Learned {
  /** The last day at each school, 0 for none. */
  readonly onDay: Readonly<Record<SchoolKind, number>>;
  /** Days at the college in this week. */
  readonly collegeDays: number;
}

export const NOTHING_LEARNED: Learned = {
  onDay: { highSchool: 0, college: 0 },
  collegeDays: 0,
};

const MONDAY = 0;
const FRIDAY = 4;
const SCHOOL_DAYS = 5;

export function hasDiploma(player: PlayerState, config: Config): boolean {
  return player.diplomaSteps >= config.highSchool.steps;
}

export function hasDegree(player: PlayerState, config: Config): boolean {
  return player.degreeSteps >= config.college.steps;
}

/** All reasons why the player cannot learn now, in a fixed order. */
export function schoolRefusals(
  school: SchoolKind,
  { time, player }: GameState,
  config: Config,
): readonly Refusal[] {
  const isCollege = school === "college";
  if (isCollege ? hasDegree(player, config) : hasDiploma(player, config)) {
    return [isCollege ? "hasDegree" : "hasDiploma"];
  }
  const reasons: readonly [boolean, Refusal][] = [
    [!isOpen(school, time, config), "late"],
    [isDrunk(player, config), "drunk"],
    [isCollege && !hasDiploma(player, config), "noDiploma"],
    [isCollege && player.moneyCents < config.college.priceCents, "noMoney"],
    [player.learned.onDay[school] === time.day, "learnedToday"],
  ];
  return reasons.flatMap(([applies, reason]) => (applies ? [reason] : []));
}

/** Begins a day at school or, if that is not possible, tells why. */
export function goToSchool(
  school: SchoolKind,
  state: GameState,
  config: Config,
): GameState {
  const reasons = schoolRefusals(school, state, config);
  if (reasons.length > 0) {
    const inside = goInside(state, school, undefined, config);
    return tell(inside, { kind: "refused", reasons });
  }
  const activity = startWork(school, config);
  const { player: visitor } = state;
  const { priceCents } = config.college;
  const player =
    school === "college"
      ? { ...visitor, moneyCents: visitor.moneyCents - priceCents }
      : visitor;
  return { ...state, player, character: { ...state.character, activity } };
}

/** The hour at which a day at school ends. */
function endHour(school: SchoolKind, config: Config): number {
  const { startsAt, hours } = config[school];
  return (startsAt + hours) % 24;
}

export function finishLearning(
  state: GameState,
  school: SchoolKind,
  config: Config,
  random: Random,
): GameState {
  const { food, rest } = config[school];
  const { time } = state;
  const hours = hoursUntil(time, endHour(school, config), config);
  const reward = (player: PlayerState): PlayerState => {
    const { onDay, collegeDays } = player.learned;
    const today = { ...onDay, [school]: time.day };
    return school === "college"
      ? { ...player, learned: { onDay: today, collegeDays: collegeDays + 1 } }
      : {
          ...player,
          diplomaSteps: player.diplomaSteps + 1,
          learned: { onDay: today, collegeDays },
        };
  };
  const after = work(state, { hours, food, rest }, reward, config, random);
  const graduates =
    school === "highSchool" &&
    !hasDiploma(state.player, config) &&
    hasDiploma(after.player, config);
  return graduates ? tell(after, { kind: "learned", school }) : after;
}

/** Decides on Friday whether the week at the college counts. */
function countWeek(state: GameState, config: Config): GameState {
  const { player } = state;
  const { collegeDays } = player.learned;
  if (collegeDays === 0) {
    return state;
  }
  const counts = collegeDays >= SCHOOL_DAYS - config.college.missedDays;
  const told = tell(state, { kind: "week", counts });
  if (!counts || hasDegree(player, config)) {
    return told;
  }
  const degreeSteps = player.degreeSteps + 1;
  const next = { ...told, player: { ...player, degreeSteps } };
  return hasDegree(next.player, config)
    ? tell(next, { kind: "learned", school: "college" })
    : next;
}

/** What the hour that has just begun means for the education. */
export function passSchoolHour(state: GameState, config: Config): GameState {
  const { time, player } = state;
  if (isOver(state)) {
    return state;
  }
  const today = weekday(time.day);
  if (today === FRIDAY && time.hour === endHour("college", config)) {
    return countWeek(state, config);
  }
  if (today === MONDAY && time.hour === MORNING) {
    const learned = { ...player.learned, collegeDays: 0 };
    return { ...state, player: { ...player, learned } };
  }
  return state;
}
