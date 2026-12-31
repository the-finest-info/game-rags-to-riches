import type { Config } from "../config/config";
import { cities, type City, type CityName } from "./cities";
import type { GameState, Random } from "./game";
import { distance } from "./map";

export type ItemKind = "coin" | "banknote" | "bottle";

export interface Item {
  readonly id: number;
  readonly kind: ItemKind;
  readonly x: number;
}

const GROUPS = {
  "South City": "southItems",
  "West City": "westItems",
  "East City": "eastItems",
  "North City": "northItems",
} as const satisfies Record<CityName, keyof Config>;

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

/** The items of a new day in one city, one in each of as many equally long sections. */
function itemsOf(
  city: City,
  cityX: number,
  config: Config,
  random: Random,
): Omit<Item, "id">[] {
  const { coinsPerDay, banknotesPerDay, bottlesPerDay } =
    config[GROUPS[city.name]];
  const kinds = shuffle<ItemKind>(
    [
      ...Array<ItemKind>(coinsPerDay).fill("coin"),
      ...Array<ItemKind>(banknotesPerDay).fill("banknote"),
      ...Array<ItemKind>(bottlesPerDay).fill("bottle"),
    ],
    random,
  );
  const section = city.length / kinds.length;
  return kinds.map((kind, index) => ({
    kind,
    x: cityX + (index + random() * BELOW_ONE) * section,
  }));
}

/** Replaces the items on the street by those of a new day, spread over each city. */
export function placeItems(
  state: GameState,
  config: Config,
  random: Random,
): GameState {
  let cityX = 0;
  const placed: Item[] = [];
  for (const city of cities) {
    for (const item of itemsOf(city, cityX, config, random)) {
      placed.push({ id: state.nextItemId + placed.length, ...item });
    }
    cityX += city.length + city.openLand.length;
  }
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
