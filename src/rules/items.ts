import type { Config } from "../config/config";
import { cities } from "./cities";
import type { GameState, Random } from "./game";
import { distance } from "./map";

export type ItemKind = "coin" | "banknote" | "bottle";

export interface Item {
  readonly id: number;
  readonly kind: ItemKind;
  readonly x: number;
}

/** Keeps rounding from moving an item into the next section or out of the city. */
const BELOW_ONE = 0.999;

function shuffle<T>(values: readonly T[], random: Random): T[] {
  const mixed = [...values];
  for (let last = mixed.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [mixed[last], mixed[other]] = [mixed[other], mixed[last]];
  }
  return mixed;
}

/** The id of the item that is being picked up but not yet handed over. */
function itemInHand({ character: { activity } }: GameState): number | null {
  return activity.kind === "pickingUp" ? activity.itemId : null;
}

/**
 * Replaces the items on the street by those of a new day: one in each of equally long sections of
 * South City, so that they are spread over the whole city.
 */
export function placeItems(
  state: GameState,
  { items: { coinsPerDay, banknotesPerDay, bottlesPerDay } }: Config,
  random: Random,
): GameState {
  const kinds = shuffle<ItemKind>(
    [
      ...Array<ItemKind>(coinsPerDay).fill("coin"),
      ...Array<ItemKind>(banknotesPerDay).fill("banknote"),
      ...Array<ItemKind>(bottlesPerDay).fill("bottle"),
    ],
    random,
  );
  // South City begins at the start of the line.
  const section = cities[0].length / kinds.length;
  const placed = kinds.map((kind, index) => ({
    id: state.nextItemId + index,
    kind,
    x: (index + random() * BELOW_ONE) * section,
  }));
  const inHand = itemInHand(state);
  return {
    ...state,
    items: [...state.items.filter(({ id }) => id === inHand), ...placed],
    nextItemId: state.nextItemId + placed.length,
  };
}

/** The nearest item that the character can reach and the player can carry. */
export function itemWithinReach(
  { items, character, player }: GameState,
  { pickUp, bottles }: Config,
): Item | undefined {
  const way = ({ x }: Item) => Math.abs(distance(character.x, x));
  return items
    .filter(
      (item) =>
        way(item) <= pickUp.reachPixels &&
        (item.kind !== "bottle" || player.bottles < bottles.carryLimit),
    )
    .sort((one, other) => way(one) - way(other))
    .at(0);
}

/** Takes an item from the street and gives it to the player. */
export function handOver(
  state: GameState,
  itemId: number,
  { items: { coinCents, banknoteCents } }: Config,
): GameState {
  const item = state.items.find(({ id }) => id === itemId);
  if (!item) {
    return state;
  }
  const gain = {
    coin: { cents: coinCents, bottles: 0 },
    banknote: { cents: banknoteCents, bottles: 0 },
    bottle: { cents: 0, bottles: 1 },
  }[item.kind];
  return {
    ...state,
    items: state.items.filter((other) => other !== item),
    player: {
      ...state.player,
      moneyCents: state.player.moneyCents + gain.cents,
      bottles: state.player.bottles + gain.bottles,
    },
  };
}
