import type { Config } from "../config/config";
import type { CharacterState } from "./character";
import type { CareerJob, JobPlace, SchoolKind } from "./cities";
import type { GameState, PlayerState, Random } from "./game";
import { isOpen } from "./places";
import { EMPTY_BELOW, isDrunk, runDown, without } from "./survival";
import { skipHours } from "./time";
import { hasHaircut } from "./trades";

export type JobName = Config["workplaces"][JobPlace];

/** Why the player does not get a job or cannot learn. */
export type Refusal =
  | "late"
  | "noHaircut"
  | "drunk"
  | "doneToday"
  | "hardDone"
  | "noDiploma"
  | "noMoney"
  | "learnedToday"
  | "hasDiploma"
  | "hasDegree"
  | "noDegree"
  | "fewDays"
  | "workedToday"
  | "blocked";

export interface JobsDone {
  /** The other days do not matter any more. */
  readonly day: number;
  readonly jobs: readonly JobName[];
}

/** Looking at the profile of the job that is offered at a place. */
export interface Reading {
  readonly kind: "reading";
  readonly place: JobPlace;
}

/** What the character does while the time of the game stands still. */
export type Occupation = JobName | SchoolKind | CareerJob;

/** Being at work or at school; the time of the game stands still until it is over. */
export interface Working {
  readonly kind: "working";
  readonly job: Occupation;
  readonly elapsedMs: number;
  readonly durationMs: number;
}

function doneToday({ time, player }: GameState): readonly JobName[] {
  return player.jobsDone.day === time.day ? player.jobsDone.jobs : [];
}

/** All reasons why the player cannot take the job of a place now, in a fixed order. */
export function refusals(
  place: JobPlace,
  state: GameState,
  config: Config,
): readonly Refusal[] {
  const job = config.workplaces[place];
  const done = doneToday(state);
  const isDone = done.includes(job);
  const isHardDone =
    config[job].isHard && !isDone && done.some((name) => config[name].isHard);
  return [
    ...(isOpen(place, state.time, config) ? [] : (["late"] as const)),
    ...(hasHaircut(state) ? [] : (["noHaircut"] as const)),
    ...(isDrunk(state.player, config) ? (["drunk"] as const) : []),
    ...(isDone ? (["doneToday"] as const) : []),
    ...(isHardDone ? (["hardDone"] as const) : []),
  ];
}

export function startWork(job: Occupation, config: Config): Working {
  return {
    kind: "working",
    job,
    elapsedMs: 0,
    durationMs: config.work.durationSeconds * 1000,
  };
}

/** What a job takes in its hours. */
interface Effort {
  readonly hours: number;
  readonly food: number;
  readonly rest: number;
}

/** The player after the first hours of a job; food and rest fall by its values, not as on the street. */
function tire(
  player: PlayerState,
  hours: number,
  effort: Effort,
  config: Config,
): PlayerState {
  const part = hours / effort.hours;
  return {
    ...player,
    food: without(player.food, effort.food * part),
    rest: without(player.rest, effort.rest * part),
    alcohol: runDown(player, hours, config).alcohol,
  };
}

/** After how many hours nothing is left to live on; Infinity if the player gets through the work. */
function hoursToLive(
  { food, rest, alcohol }: PlayerState,
  effort: Effort,
  { runDown: { fullAlcoholHours } }: Config,
): number {
  const lasts = (value: number, loss: number) => {
    if (value < EMPTY_BELOW) {
      return 0;
    }
    if (value - loss >= EMPTY_BELOW) {
      return Infinity;
    }
    return Math.min(value / loss, 1) * effort.hours;
  };
  const fallsBy = (100 * effort.hours) / fullAlcoholHours;
  return Math.max(
    Math.min(lasts(food, effort.food), lasts(rest, effort.rest)),
    lasts(alcohol, fallsBy),
  );
}

/**
 * Lets the hours of a job pass. The reward is given before the time is skipped, so that the hours passed
 * find it, and only if the player lives through the work.
 */
export function work(
  state: GameState,
  effort: Effort,
  reward: (player: PlayerState) => PlayerState,
  config: Config,
  random: Random,
): GameState {
  const character: CharacterState = {
    ...state.character,
    activity: { kind: "standing" },
  };
  const end = hoursToLive(state.player, effort, config);
  const survives = end === Infinity;
  const hours = survives ? effort.hours : end;
  const tired = tire(state.player, hours, effort, config);
  const player = survives ? reward(tired) : tired;
  return skipHours({ ...state, character, player }, hours, config, random);
}

export function finishJob(
  state: GameState,
  job: JobName,
  config: Config,
  random: Random,
): GameState {
  const { payCents } = config[job];
  const jobsDone = {
    day: state.time.day,
    jobs: [...doneToday(state), job],
  };
  const reward = (player: PlayerState): PlayerState => ({
    ...player,
    moneyCents: player.moneyCents + payCents,
    jobsDone,
  });
  return work(state, config[job], reward, config, random);
}
