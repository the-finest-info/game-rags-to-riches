import type { Config } from "../config/config";
import type { CharacterState } from "./character";
import type { RoomKind } from "./cities";
import type { GameState, PlayerState, Random } from "./game";
import { runDown } from "./survival";
import { hoursUntilMorning, isDaytime, skipHours, skipToMorning } from "./time";
import { buy, goInside, missesMoney } from "./trades";

/** Being asleep in a bed; the time of the game stands still until the character wakes up. */
export interface Sleeping {
  readonly kind: "sleeping";
  readonly elapsedMs: number;
  readonly durationMs: number;
  readonly restPerHour: number;
}

const NIGHTS = 7;

/** How many nights the player can still sleep in a house without paying. */
export function nightsLeft(
  room: RoomKind,
  { time, player }: GameState,
): number {
  return Math.max((player.roomUntilDay[room] ?? 0) - time.day, 0);
}

/** The player after paying for a bed, or nothing if nothing is paid. */
function payForBed(
  place: "hostel" | RoomKind,
  state: GameState,
  config: Config,
): PlayerState | undefined {
  const { time, player } = state;
  if (place === "hostel") {
    return isDaytime(time.hour) ? undefined : buy(player, config.hostel, {});
  }
  if (nightsLeft(place, state) > 0) {
    return undefined;
  }
  // A day ends at 7 am, so the night after midnight counts as well.
  const roomUntilDay = {
    ...player.roomUntilDay,
    [place]: time.day + NIGHTS,
  };
  return buy(player, config[place], { roomUntilDay });
}

/** Pays if needed and begins to sleep or, if that is not possible, to be inside. */
export function goToRoom(
  place: "hostel" | RoomKind,
  state: GameState,
  config: Config,
): GameState {
  const player = payForBed(place, state, config);
  const hasRoom = place !== "hostel" && nightsLeft(place, state) > 0;
  const paysForNight = player !== undefined && !isDaytime(state.time.hour);
  if (!hasRoom && !paysForNight) {
    const refusal = missesMoney(state, (visitor) =>
      payForBed(place, visitor, config),
    );
    return goInside(state, place, player, refusal, config);
  }
  const sleeping: Sleeping = {
    kind: "sleeping",
    elapsedMs: 0,
    durationMs: config.sleep.durationSeconds * 1000,
    restPerHour: config[place].restPerHour,
  };
  return {
    ...state,
    character: { ...state.character, activity: sleeping },
    player: player ?? state.player,
  };
}

/**
 * The next morning or, after sleep in the daytime, some hours later, with what the hours slept bring and
 * take; sleep alone never empties the food.
 */
export function wakeUp(
  state: GameState,
  { restPerHour }: Sleeping,
  config: Config,
  random: Random,
): GameState {
  const { player, time } = state;
  const isNap = isDaytime(time.hour);
  const hours = isNap ? config.sleep.napHours : hoursUntilMorning(time, config);
  const later = runDown(player, hours, config);
  const leastFood = Math.min(player.food, config.sleep.foodLeft);
  const rested: PlayerState = {
    ...later,
    food: Math.max(later.food, leastFood),
    rest: Math.min(player.rest + restPerHour * hours, 100),
  };
  const character: CharacterState = {
    ...state.character,
    activity: { kind: "standing" },
  };
  const awake = { ...state, character, player: rested };
  return isNap
    ? skipHours(awake, hours, config, random)
    : skipToMorning(awake, config, random);
}
