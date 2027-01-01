import type { Config } from "../config/config";
import { type Banking, startBanking, stepBanking } from "./bank";
import { finishWorkday, goToWork } from "./career";
import type { DoorwayKind } from "./cities";
import { type Jailed, leaveJail } from "./enemies";
import type { Actions, GameState, Random } from "./game";
import { handOver, itemWithinReach } from "./items";
import {
  finishJob,
  type Reading,
  type Refusal,
  refusals,
  startWork,
  type Working,
} from "./jobs";
import { doorwayAt, START_X, wrap } from "./map";
import { isCareerJob, isJobPlace, isOpen, isSchool } from "./places";
import { goToRoom, type Sleeping, wakeUp } from "./rooms";
import { finishLearning, goToSchool } from "./school";
import {
  arrive,
  type Boarding,
  type Buying,
  buyTicket,
  depart,
  type Riding,
  useStation,
} from "./subway";
import { hasEnded } from "./survival";
import { goInside, trade } from "./trades";

export type Direction = "left" | "right";

export interface PickingUp {
  readonly kind: "pickingUp";
  readonly elapsedMs: number;
  readonly durationMs: number;
  /** Null as soon as the item is handed over. */
  readonly itemId: number | null;
}

/** Going into a place. */
export interface Entering {
  readonly kind: "entering";
  readonly elapsedMs: number;
  readonly durationMs: number;
  readonly place: DoorwayKind;
}

/** Being in a place. */
export interface Inside {
  readonly kind: "inside";
  readonly elapsedMs: number;
  readonly durationMs: number;
  readonly place: DoorwayKind;
  /** Whether the visit brought a trade. */
  readonly traded: boolean;
  /** The first reason why the character is sent away, null if there is none. */
  readonly refusal: Refusal | null;
}

export interface CharacterState {
  /** Middle of the character, with fractions. */
  readonly x: number;
  readonly facing: Direction;
  readonly activity:
    | { readonly kind: "standing" }
    | { readonly kind: "walking" }
    | PickingUp
    | Entering
    | Inside
    | Sleeping
    | Reading
    | Banking
    | Working
    | Buying
    | Boarding
    | Riding
    | Jailed;
}

export function startCharacter(): CharacterState {
  return { x: START_X, facing: "right", activity: { kind: "standing" } };
}

function walkOrStand(
  { x, facing }: CharacterState,
  walk: Direction | null,
  config: Config,
  stepMs: number,
): CharacterState {
  if (walk === null) {
    return { x, facing, activity: { kind: "standing" } };
  }
  const way = (config.walking.speedPixelsPerSecond * stepMs) / 1000;
  return {
    x: wrap(x + (walk === "right" ? way : -way)),
    facing: walk,
    activity: { kind: "walking" },
  };
}

export function stepCharacter(
  state: GameState,
  actions: Actions,
  config: Config,
  random: Random,
  stepMs: number,
): GameState {
  const { character } = state;
  const { activity } = character;
  const goOn = (from: GameState): GameState => ({
    ...from,
    character: walkOrStand(from.character, actions.walk, config, stepMs),
  });
  /** Goes on, unless what has just come to its end has ended the game as well. */
  const goOnOrEnd = (from: GameState): GameState =>
    hasEnded(from, config)
      ? {
          ...from,
          character: { ...from.character, activity: { kind: "standing" } },
        }
      : goOn(from);

  if (activity.kind === "pickingUp") {
    const { durationMs } = activity;
    const elapsedMs = activity.elapsedMs + stepMs;
    let { itemId } = activity;
    let next = state;
    // Before the end is checked, because half and end can fall into one step.
    if (itemId !== null && elapsedMs >= durationMs / 2) {
      next = handOver(next, itemId, config);
      itemId = null;
    }
    if (elapsedMs >= durationMs) {
      return goOnOrEnd(next);
    }
    return {
      ...next,
      character: { ...character, activity: { ...activity, elapsedMs, itemId } },
    };
  }

  if (activity.kind === "reading") {
    if (actions.presses.has("leave")) {
      return goOn(state);
    }
    const { place } = activity;
    if (
      !actions.presses.has("enter") ||
      refusals(place, state, config).length > 0
    ) {
      return state;
    }
    const working = startWork(config.workplaces[place], config);
    return { ...state, character: { ...character, activity: working } };
  }

  if (activity.kind === "banking") {
    return actions.presses.has("leave")
      ? goOn(state)
      : stepBanking(state, activity, actions);
  }

  if (activity.kind !== "standing" && activity.kind !== "walking") {
    const elapsedMs = activity.elapsedMs + stepMs;
    if (elapsedMs < activity.durationMs) {
      return {
        ...state,
        character: { ...character, activity: { ...activity, elapsedMs } },
      };
    }
    if (activity.kind === "inside") {
      return goOn(state);
    }
    if (activity.kind === "buying") {
      return goOn(buyTicket(state, config));
    }
    if (activity.kind === "boarding") {
      return depart(state, activity.to, config);
    }
    if (activity.kind === "riding") {
      return goOn(arrive(state, activity.to));
    }
    if (activity.kind === "jailed") {
      return goOnOrEnd(leaveJail(state, config, random));
    }
    if (activity.kind === "sleeping") {
      return goOnOrEnd(wakeUp(state, activity, config, random));
    }
    if (activity.kind === "working") {
      const { job } = activity;
      let after: GameState;
      if (isSchool(job)) {
        after = finishLearning(state, job, config, random);
      } else if (isCareerJob(job)) {
        after = finishWorkday(state, job, config, random);
      } else {
        after = finishJob(state, job, config, random);
      }
      return goOnOrEnd(after);
    }
    const { place } = activity;
    if (isJobPlace(place)) {
      const reading: Reading = { kind: "reading", place };
      return { ...state, character: { ...character, activity: reading } };
    }
    if (place === "bank") {
      const banking = startBanking(actions.walk);
      return { ...state, character: { ...character, activity: banking } };
    }
    if (isSchool(place)) {
      return goToSchool(place, state, config);
    }
    if (isCareerJob(place)) {
      return goToWork(place, state, config);
    }
    switch (place) {
      case "hostel":
      case "westRooms":
      case "westFlat":
      case "eastRooms":
      case "northLoft":
        return goToRoom(place, state, config);
      default:
        return goInside(state, place, trade(place, state, config), config);
    }
  }

  const item = actions.presses.has("pickUp")
    ? itemWithinReach(state, config)
    : undefined;
  if (item) {
    const pickingUp: PickingUp = {
      kind: "pickingUp",
      elapsedMs: 0,
      durationMs: config.pickUp.durationSeconds * 1000,
      itemId: item.id,
    };
    return { ...state, character: { ...character, activity: pickingUp } };
  }

  const doorway = actions.presses.has("enter")
    ? doorwayAt(character.x)
    : undefined;
  if (doorway && isOpen(doorway.place, state.time, config)) {
    const entering: Entering = {
      kind: "entering",
      elapsedMs: 0,
      durationMs: config.doorway.enterDurationSeconds * 1000,
      place: doorway.place,
    };
    return {
      ...state,
      character: { ...character, x: doorway.middle, activity: entering },
    };
  }

  const atStation = actions.presses.has("enter")
    ? useStation(state, config)
    : undefined;
  return atStation ?? goOn(state);
}
