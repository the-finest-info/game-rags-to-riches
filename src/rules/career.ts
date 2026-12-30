import type { Config } from "../config/config";
import type { CareerJob } from "./cities";
import type { GameState, PlayerState, Random } from "./game";
import { type Refusal, startWork, work } from "./jobs";
import { tell } from "./news";
import { isOpen } from "./places";
import { hasDegree, hasDiploma } from "./school";
import { isDrunk, isOver } from "./survival";
import { hoursUntil, MORNING, weekday } from "./time";
import { goInside, hasHaircut } from "./trades";

/** From the first to the last step. */
export const CAREER: readonly CareerJob[] = [
  "packer",
  "clerk",
  "manager",
  "director",
];

export interface Career {
  readonly job: CareerJob | null;
  /** Over the whole game. */
  readonly daysWorked: Readonly<Record<CareerJob, number>>;
  /** The day on which no more regular work can begin, 0 at first. */
  readonly closedOnDay: number;
  /** Of this week, in the current job. */
  readonly missedDays: number;
  /** Not yet paid. */
  readonly salaryCents: number;
  /** The first day on which a job can be had again. */
  readonly blockedUntilDay: Readonly<Record<CareerJob, number>>;
}

const NONE = { packer: 0, clerk: 0, manager: 0, director: 0 };

export const NO_CAREER: Career = {
  job: null,
  daysWorked: NONE,
  closedOnDay: 0,
  missedDays: 0,
  salaryCents: 0,
  blockedUntilDay: NONE,
};

const MONDAY = 0;
const FRIDAY = 4;

export function jobBefore(job: CareerJob): CareerJob | undefined {
  return CAREER[CAREER.indexOf(job) - 1];
}

export function jobAfter(job: CareerJob): CareerJob | undefined {
  return CAREER[CAREER.indexOf(job) + 1];
}

export function isBlocked(
  job: CareerJob,
  { time, player }: GameState,
): boolean {
  return time.day < player.career.blockedUntilDay[job];
}

function withCareer(state: GameState, changes: Partial<Career>): GameState {
  const { player } = state;
  const career = { ...player.career, ...changes };
  return { ...state, player: { ...player, career } };
}

/** All reasons why the player cannot begin to work now, in a fixed order. */
export function careerRefusals(
  job: CareerJob,
  state: GameState,
  config: Config,
): readonly Refusal[] {
  const { time, player } = state;
  const { daysBefore, needsDegree } = config[job];
  const before = jobBefore(job);
  const reasons: readonly [boolean, Refusal][] = [
    [!isOpen(job, time, config), "late"],
    [!hasHaircut(state), "noHaircut"],
    [isDrunk(player, config), "drunk"],
    [!hasDiploma(player, config), "noDiploma"],
    [needsDegree && !hasDegree(player, config), "noDegree"],
    [
      before !== undefined && player.career.daysWorked[before] < daysBefore,
      "fewDays",
    ],
    [player.career.closedOnDay === time.day, "workedToday"],
    [isBlocked(job, state), "blocked"],
  ];
  return reasons.flatMap(([applies, reason]) => (applies ? [reason] : []));
}

/** Pays what the player has earned, if there is anything. */
function paySalary(state: GameState): GameState {
  const { player } = state;
  const { salaryCents } = player.career;
  if (salaryCents === 0) {
    return state;
  }
  const moneyCents = player.moneyCents + salaryCents;
  const paid = { ...state, player: { ...player, moneyCents } };
  return tell(withCareer(paid, { salaryCents: 0 }), {
    kind: "paid",
    cents: salaryCents,
  });
}

/** Takes the job from the player and blocks it until the next Monday. */
function dismiss(
  state: GameState,
  job: CareerJob,
  reason: "drunk" | "missedDays",
): GameState {
  const { day } = state.time;
  const { blockedUntilDay } = state.player.career;
  const nextMonday = day - weekday(day) + 7;
  return withCareer(
    paySalary(tell(state, { kind: "dismissed", reason, job })),
    {
      job: null,
      missedDays: 0,
      blockedUntilDay: { ...blockedUntilDay, [job]: nextMonday },
    },
  );
}

/** Begins a day at work or, if that is not possible, tells why. */
export function goToWork(
  job: CareerJob,
  state: GameState,
  config: Config,
): GameState {
  const { time, player } = state;
  const { career } = player;
  const inside = goInside(state, job, undefined, config);
  if (
    career.job === job &&
    isOpen(job, time, config) &&
    isDrunk(player, config)
  ) {
    const dismissed = dismiss(inside, job, "drunk");
    return withCareer(dismissed, { closedOnDay: time.day });
  }
  const reasons = careerRefusals(job, state, config);
  if (reasons.length > 0) {
    return tell(inside, { kind: "refused", reasons });
  }
  const activity = startWork(job, config);
  return withCareer(
    { ...state, character: { ...state.character, activity } },
    {
      job,
      closedOnDay: time.day,
      missedDays: career.job === job ? career.missedDays : 0,
    },
  );
}

/** The hour at which a day at work ends. */
function endHour(job: CareerJob, config: Config): number {
  const { startsAt, hours } = config[job];
  return (startsAt + hours) % 24;
}

export function finishWorkday(
  state: GameState,
  job: CareerJob,
  config: Config,
  random: Random,
): GameState {
  const { food, rest, payCents } = config[job];
  const hours = hoursUntil(state.time, endHour(job, config), config);
  const reward = (player: PlayerState): PlayerState => {
    const { career } = player;
    const days = career.daysWorked[job] + 1;
    return {
      ...player,
      career: {
        ...career,
        daysWorked: { ...career.daysWorked, [job]: days },
        salaryCents: career.salaryCents + payCents,
      },
    };
  };
  const after = work(state, { hours, food, rest }, reward, config, random);
  const next = jobAfter(job);
  const daysOf = ({ player }: GameState) => player.career.daysWorked[job];
  const opensNext =
    next !== undefined &&
    daysOf(state) < config[next].daysBefore &&
    daysOf(after) >= config[next].daysBefore;
  return opensNext ? tell(after, { kind: "nextJob", job: next }) : after;
}

function missDay(state: GameState, job: CareerJob, config: Config): GameState {
  const days = state.player.career.missedDays + 1;
  return days >= config.regularWork.missedDays
    ? dismiss(state, job, "missedDays")
    : tell(withCareer(state, { missedDays: days }), {
        kind: "missedDay",
        days,
      });
}

/** What the hour that has just begun means for the regular job. */
export function passCareerHour(state: GameState, config: Config): GameState {
  const { day, hour } = state.time;
  const today = weekday(day);
  if (isOver(state) || today > FRIDAY) {
    return state;
  }
  const { job, closedOnDay } = state.player.career;
  let next = state;
  if (job) {
    const { startsAt } = config[job];
    const lateFrom = (startsAt + config.regularWork.onTimeHours) % 24;
    if (hour === lateFrom && closedOnDay !== day) {
      next = missDay(next, job, config);
    }
    // After a dismissal the salary is paid already.
    if (today === FRIDAY && hour === endHour(job, config)) {
      next = paySalary(next);
    }
  }
  return today === MONDAY && hour === MORNING
    ? withCareer(next, { missedDays: 0 })
    : next;
}
