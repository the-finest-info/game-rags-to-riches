import type { ItemKind } from "../rules/items";
import type { Sprite } from "./sprite";

/** The pictures of the items; made for this project. */
export const itemSprites: Readonly<Record<ItemKind, Sprite>> = {
  coin: {
    colours: { c: "coin", s: "coinShade" },
    rows: [".ccc.", "ccscc", "ccscc", "ccscc", ".ccc."],
  },
  banknote: {
    colours: { n: "banknote", i: "banknoteInk" },
    rows: [
      "nnnnnnnnnnn",
      "nnnniiinnnn",
      "ninnininnin",
      "nnnniiinnnn",
      "nnnnnnnnnnn",
    ],
  },
  bottle: {
    colours: { b: "bottle", l: "bottleLabel" },
    rows: ["bbbbbbb.....", "bbllllbbb...", "bbllllbbbbbb", "bbbbbbb....."],
  },
};
