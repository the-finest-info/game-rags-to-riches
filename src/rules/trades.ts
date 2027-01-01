import type { Config } from "../config/config";
import type { Inside } from "./character";
import type { DoorwayKind, PlaceKind, RoomKind } from "./cities";
import type { GameState, PlayerState } from "./game";
import type { Refusal } from "./jobs";

/** A place where nobody sleeps. */
export type ShopKind = Exclude<PlaceKind, "hostel" | RoomKind>;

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

/** Pays the price for something, if there is enough money. */
export function buy(
  player: PlayerState,
  { priceCents }: { readonly priceCents: number },
  goods: Partial<PlayerState>,
): PlayerState | undefined {
  return player.moneyCents < priceCents
    ? undefined
    : { ...player, ...goods, moneyCents: player.moneyCents - priceCents };
}

function buyFood(
  player: PlayerState,
  offer: Config["foodShop"],
): PlayerState | undefined {
  return buy(player, offer, {
    food: Math.min(player.food + offer.food, 100),
    rest: Math.min(player.rest + offer.rest, 100),
  });
}

function buyAlcohol(
  player: PlayerState,
  offer: Config["bar"],
): PlayerState | undefined {
  const alcohol = Math.min(player.alcohol + offer.alcohol, 100);
  return buy(player, offer, { alcohol });
}

/** Sells one ticket, if there is one. */
function sellTicket(
  player: PlayerState,
  { pawnShop }: Config,
): PlayerState | undefined {
  if (player.tickets === 0) {
    return undefined;
  }
  const moneyCents = player.moneyCents + pawnShop.ticketCents;
  return { ...player, moneyCents, tickets: player.tickets - 1 };
}

/** Swaps a bone for bottles, as many as the player can still carry. */
function feedDog(
  player: PlayerState,
  { bottles: { carryLimit }, junkyard }: Config,
): PlayerState | undefined {
  if (player.bones === 0 || player.bottles >= carryLimit) {
    return undefined;
  }
  const bottles = Math.min(player.bottles + junkyard.bottles, carryLimit);
  return { ...player, bones: player.bones - 1, bottles };
}

/** Whether the character looks shaven today. */
export function hasHaircut({ time, player }: GameState): boolean {
  return time.day < player.haircutUntilDay;
}

/** The player after the trade of a visit, or nothing if none is made. */
export function trade(
  place: ShopKind,
  { time, player }: GameState,
  config: Config,
): PlayerState | undefined {
  switch (place) {
    case "allNightStore":
    case "foodShop":
      return sellBottles(player, config) ?? buyFood(player, config[place]);
    case "wineShop":
    case "liquorStore":
      return sellBottles(player, config) ?? buyAlcohol(player, config[place]);
    case "snackBar":
    case "allNightSnackBar":
    case "restaurant":
      return buyFood(player, config[place]);
    case "bar":
      return buyAlcohol(player, config.bar);
    case "soupKitchen":
      return { ...player, food: 100 };
    case "pawnShop":
      return sellTicket(player, config);
    case "barber": {
      const haircutUntilDay = time.day + config.barber.haircutDays;
      return buy(player, config.barber, { haircutUntilDay });
    }
    case "butcher":
      return buy(player, config.butcher, {
        bones: player.bones + config.butcher.bones,
      });
    case "junkyard":
      return feedDog(player, config);
  }
}

/** The reason for a visit that brings nothing: the money, if the same visit with enough of it brings something. */
export function missesMoney(
  state: GameState,
  visit: (state: GameState) => PlayerState | undefined,
): "noMoney" | null {
  const rich = { ...state.player, moneyCents: Infinity };
  return !visit(state) && visit({ ...state, player: rich }) ? "noMoney" : null;
}

/** Begins to be inside, with the player after a trade, if one was made, or with the reason to be sent away. */
export function goInside(
  state: GameState,
  place: DoorwayKind,
  player: PlayerState | undefined,
  refusal: Refusal | null,
  config: Config,
): GameState {
  const inside: Inside = {
    kind: "inside",
    elapsedMs: 0,
    durationMs: config.doorway.insideDurationSeconds * 1000,
    place,
    traded: player !== undefined,
    refusal,
  };
  return {
    ...state,
    character: { ...state.character, activity: inside },
    player: player ?? state.player,
  };
}

/** Makes the trade of a shop, if one is possible, and begins to be inside. */
export function visitShop(
  place: ShopKind,
  state: GameState,
  config: Config,
): GameState {
  const visit = (visitor: GameState) => trade(place, visitor, config);
  return goInside(
    state,
    place,
    visit(state),
    missesMoney(state, visit),
    config,
  );
}
