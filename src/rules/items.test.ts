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

const PER_DAY = 13;
const start = startGame(config, seededRandom());

function withItems(...items: readonly Item[]): GameState {
  return { ...start, items };
}

function count(items: readonly Item[], kind: ItemKind): number {
  return items.filter((item) => item.kind === kind).length;
}

/** The nearest item for a character at a position. */
function reach(x: number, state: GameState, using: Config = config) {
  return itemWithinReach(
    { ...state, character: { ...state.character, x } },
    using,
  )?.id;
}

describe("placeItems", () => {
  it("places the configured number of each kind", () => {
    expect(start.items).toHaveLength(PER_DAY);
    expect(count(start.items, "coin")).toBe(6);
    expect(count(start.items, "banknote")).toBe(3);
    expect(count(start.items, "bottle")).toBe(4);
  });

  it.each([
    ["the lowest", () => 0],
    ["the highest", () => 1 - Number.EPSILON],
    ["mixed", seededRandom(7)],
  ])("puts one item into each section with %s numbers", (_, random) => {
    const { items } = placeItems(start, config, random);
    const section = cities[0].length / PER_DAY;
    expect(items).toHaveLength(PER_DAY);
    items.forEach(({ x }, index) => {
      expect(x).toBeGreaterThanOrEqual(index * section);
      expect(x).toBeLessThan((index + 1) * section);
      expect(cityAt(x)).toBe(cities[0]);
    });
  });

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
