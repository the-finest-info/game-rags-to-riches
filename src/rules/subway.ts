import type { Config } from "../config/config";
import type { CityName } from "./cities";
import type { GameState } from "./game";
import { arrivalAt, stationPlaceAt } from "./map";

/** Standing at the ticket window. */
export interface Buying {
  readonly kind: "buying";
  readonly elapsedMs: number;
  readonly durationMs: number;
}

/** Going in at a door of the station. */
export interface Boarding {
  readonly kind: "boarding";
  readonly elapsedMs: number;
  readonly durationMs: number;
  readonly to: CityName;
}

/** On the way to another city. */
export interface Riding {
  readonly kind: "riding";
  readonly elapsedMs: number;
  readonly durationMs: number;
  readonly to: CityName;
}

/** Begins to buy or to ride at the station; nothing happens elsewhere or if the player cannot pay. */
export function useStation(
  state: GameState,
  { doorway, subway }: Config,
): GameState | undefined {
  const { character, player } = state;
  const place = stationPlaceAt(character.x);
  if (
    place?.kind === "window" &&
    player.moneyCents >= subway.ticketPriceCents
  ) {
    const buying: Buying = {
      kind: "buying",
      elapsedMs: 0,
      durationMs: subway.purchaseDurationSeconds * 1000,
    };
    return { ...state, character: { ...character, activity: buying } };
  }
  if (place?.kind === "door" && player.tickets > 0) {
    const boarding: Boarding = {
      kind: "boarding",
      elapsedMs: 0,
      durationMs: doorway.enterDurationSeconds * 1000,
      to: place.to,
    };
    return {
      ...state,
      character: { ...character, x: place.middle, activity: boarding },
      player: { ...player, tickets: player.tickets - 1 },
    };
  }
  return undefined;
}

/** Takes the price and hands over the ticket. */
export function buyTicket(state: GameState, { subway }: Config): GameState {
  const { player } = state;
  return {
    ...state,
    player: {
      ...player,
      moneyCents: player.moneyCents - subway.ticketPriceCents,
      tickets: player.tickets + 1,
    },
  };
}

/** The character stays at the door where it went in until it arrives. */
export function depart(
  state: GameState,
  to: CityName,
  { subway }: Config,
): GameState {
  const riding: Riding = {
    kind: "riding",
    elapsedMs: 0,
    durationMs: subway.rideDurationSeconds * 1000,
    to,
  };
  return { ...state, character: { ...state.character, activity: riding } };
}

export function arrive(state: GameState, to: CityName): GameState {
  return { ...state, character: { ...state.character, x: arrivalAt(to) } };
}
