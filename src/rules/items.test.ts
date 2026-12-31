import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig as config } from "../testing/config";
import { seededRandom } from "../testing/random";
import { cities } from "./cities";
import { type GameState, startGame } from "./game";
import {
  handOver,
  type Item,
  type ItemKind,
  itemWithinReach,
  placeItems,
} from "./items";
import { cityAt, LINE_LENGTH } from "./map";

const PER_DAY = 20;
const start = startGame(config, seededRandom());

function withItems(...items: readonly Item[]): GameState {
  return { ...start, items };
}

function count(items: readonly Item[], kind: ItemKind): number {
  return items.filter((item) => item.kind === kind).length;
}

function cityStart(index: number): number {
  let offset = 0;
  for (const { length, openLand } of cities.slice(0, index)) {
    offset += length + openLand.length;
  }
  return offset;
}

function inCity(items: readonly Item[], index: number): readonly Item[] {
  return items.filter(({ x }) => cityAt(x) === cities[index]);
}

/** The nearest item for a character at a position. */
function reach(x: number, state: GameState, using: Config = config) {
  return itemWithinReach(
    { ...state, character: { ...state.character, x } },
    using,
  )?.id;
}

describe("placeItems", () => {
  it("places the configured number of each kind in each city", () => {
    expect(start.items).toHaveLength(PER_DAY);
    for (const { x } of start.items) {
      expect(cityAt(x)).toBeDefined();
    }

    const expected = [
      { coin: 6, banknote: 3, bottle: 4 },
      { coin: 2, banknote: 1, bottle: 3 },
      { coin: 0, banknote: 0, bottle: 1 },
      { coin: 0, banknote: 0, bottle: 0 },
    ] as const;

    expected.forEach((want, index) => {
      const placed = inCity(start.items, index);
      expect(count(placed, "coin")).toBe(want.coin);
      expect(count(placed, "banknote")).toBe(want.banknote);
      expect(count(placed, "bottle")).toBe(want.bottle);
    });
  });

  it("places items in North City when configured", () => {
    const withNorth: Config = {
      ...config,
      northItems: { coinsPerDay: 1, banknotesPerDay: 2, bottlesPerDay: 3 },
    };
    const { items } = placeItems(start, withNorth, seededRandom(5));
    const north = inCity(items, 3);
    expect(north).toHaveLength(6);
    expect(count(north, "coin")).toBe(1);
    expect(count(north, "banknote")).toBe(2);
    expect(count(north, "bottle")).toBe(3);
  });

  it("places no items when every city is configured with 0", () => {
    const none = { coinsPerDay: 0, banknotesPerDay: 0, bottlesPerDay: 0 };
    const empty: Config = {
      ...config,
      southItems: none,
      westItems: none,
      eastItems: none,
      northItems: none,
    };
    const after = placeItems(start, empty, seededRandom(4));
    expect(after.items).toEqual([]);
    expect(after.nextItemId).toBe(start.nextItemId);
  });

  it.each([
    ["the lowest", () => 0],
    ["the highest", () => 1 - Number.EPSILON],
    ["mixed", seededRandom(7)],
  ])(
    "puts one item into each section of every city with %s numbers",
    (_, random) => {
      const allCities: Config = {
        ...config,
        northItems: { coinsPerDay: 1, banknotesPerDay: 2, bottlesPerDay: 1 },
      };
      const counts = [13, 6, 1, 4];
      const { items } = placeItems(start, allCities, random);
      expect(items).toHaveLength(24);
      for (const { x } of items) {
        expect(cityAt(x)).toBeDefined();
      }
      cities.forEach((city, cityIndex) => {
        const placed = [...inCity(items, cityIndex)].sort((a, b) => a.x - b.x);
        const expected = counts[cityIndex];
        const startX = cityStart(cityIndex);
        const section = city.length / expected;
        expect(placed).toHaveLength(expected);
        placed.forEach(({ x }, index) => {
          expect(x).toBeGreaterThanOrEqual(startX + index * section);
          expect(x).toBeLessThan(startX + (index + 1) * section);
          expect(cityAt(x)).toBe(city);
        });
      });
    },
  );

  it("mixes the kinds by chance", () => {
    const kinds = (seed: number) =>
      placeItems(start, config, seededRandom(seed)).items.map(
        ({ kind }) => kind,
      );
    expect(kinds(1)).toEqual(kinds(1));
    expect(kinds(1)).not.toEqual(kinds(2));
  });

  it("replaces the old items and uses no id twice", () => {
    const next = placeItems(start, config, seededRandom(2));
    const again = placeItems(next, config, seededRandom(3));
    expect(again.items).toHaveLength(PER_DAY);
    const ids = [start, next, again].flatMap(({ items }) =>
      items.map(({ id }) => id),
    );
    expect(new Set(ids).size).toBe(3 * PER_DAY);
  });

  it("keeps the item that is just being picked up", () => {
    const [item] = start.items;
    const activity = {
      kind: "pickingUp",
      elapsedMs: 0,
      durationMs: 600,
      itemId: item.id,
    } as const;
    const picking = { ...start, character: { ...start.character, activity } };
    const { items } = placeItems(picking, config, seededRandom(2));
    expect(items).toHaveLength(PER_DAY + 1);
    expect(items).toContainEqual(item);
  });
});

describe("itemWithinReach", () => {
  const coin: Item = { id: 1, kind: "coin", x: 100 };
  const bottle: Item = { id: 2, kind: "bottle", x: 106 };

  it("finds an item up to the configured distance", () => {
    expect(reach(90, withItems(coin))).toBe(1);
    expect(reach(110, withItems(coin))).toBe(1);
    expect(reach(89.5, withItems(coin))).toBeUndefined();
    expect(reach(110.5, withItems(coin))).toBeUndefined();
  });

  it("finds the nearest item", () => {
    expect(reach(102, withItems(bottle, coin))).toBe(1);
    expect(reach(104, withItems(coin, bottle))).toBe(2);
  });

  it("reaches across the end of the line", () => {
    const first: Item = { id: 3, kind: "coin", x: 4 };
    expect(reach(LINE_LENGTH - 4, withItems(first))).toBe(3);
  });

  it("does not count bottles beyond the limit but still finds money", () => {
    const full = (...items: Item[]) => ({
      ...withItems(...items),
      player: { ...start.player, bottles: 5 },
    });
    expect(reach(106, full(bottle))).toBeUndefined();
    expect(reach(106, full(bottle, coin))).toBe(1);
  });
});

describe("handOver", () => {
  it.each([
    ["coin", { moneyCents: 210, bottles: 1 }],
    ["banknote", { moneyCents: 300, bottles: 1 }],
    ["bottle", { moneyCents: 200, bottles: 2 }],
  ] as const)("gives the player a %s and removes it", (kind, expected) => {
    const other: Item = { id: 8, kind: "coin", x: 50 };
    const state = withItems({ id: 7, kind, x: 60 }, other);
    const after = handOver(state, 7, config);
    expect(after.player).toEqual({ ...start.player, ...expected });
    expect(after.items).toEqual([other]);
  });

  it("gives nothing for an item that is not there", () => {
    const state = withItems();
    expect(handOver(state, 7, config)).toEqual(state);
  });
});
