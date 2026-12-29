import type { Config } from "../config/config";
import type { PlaceKind } from "./cities";
import type { GameState, PlayerState } from "./game";

/** Sells all bottles, if there are any. */
function sellBottles(
  player: PlayerState,
  { bottles }: Config,
): PlayerState | undefined {
  if (player.bottles === 0) {
    return undefined;
  }
  const moneyCents = player.moneyCents + player.bottles * bottles.refundCents;
  return { ...player, moneyCents, bottles: 0 };
}

/** Buys food or alcohol, if there is enough money. */
function buy(
  player: PlayerState,
  offer: {
    readonly priceCents: number;
    readonly food?: number;
    readonly alcohol?: number;
  },
): PlayerState | undefined {
  const { priceCents, food = 0, alcohol = 0 } = offer;
  if (player.moneyCents < priceCents) {
    return undefined;
  }
  return {
    ...player,
    moneyCents: player.moneyCents - priceCents,
    food: Math.min(player.food + food, 100),
    alcohol: Math.min(player.alcohol + alcohol, 100),
  };
}

/** The player after the trade of a visit, or nothing if none is made. */
export function trade(
  place: PlaceKind,
  { player }: GameState,
  config: Config,
): PlayerState | undefined {
  switch (place) {
    case "allNightStore":
    case "foodShop":
    case "wineShop":
    case "liquorStore":
      return sellBottles(player, config) ?? buy(player, config[place]);
    case "snackBar":
    case "allNightSnackBar":
    case "restaurant":
    case "bar":
      return buy(player, config[place]);
    case "soupKitchen":
      return { ...player, food: 100 };
    case "pawnShop":
      return player.tickets === 0
        ? undefined
        : {
            ...player,
            moneyCents: player.moneyCents + config.pawnShop.ticketCents,
            tickets: player.tickets - 1,
          };
  }
}
