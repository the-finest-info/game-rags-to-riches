import type { Config } from "../config/config";
import type { GameState } from "./game";
import { stationPlaceAt } from "./map";

/** Standing at the ticket window. */
export interface Buying {
  readonly kind: "buying";
  readonly elapsedMs: number;
  readonly durationMs: number;
}

/** What begins when the character uses the station, or nothing. */
export function useStation(
  { character, player }: GameState,
  { subway }: Config,
): Buying | undefined {
  const place = stationPlaceAt(character.x);
  if (
    place?.kind === "window" &&
    player.moneyCents >= subway.ticketPriceCents
  ) {
    return {
      kind: "buying",
      elapsedMs: 0,
      durationMs: subway.purchaseDurationSeconds * 1000,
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
