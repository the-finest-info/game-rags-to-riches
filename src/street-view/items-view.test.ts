import { describe, expect, it } from "vitest";
import type { Artwork, Picture } from "../assets/artwork";
import { startGame } from "../rules/game";
import type { ItemKind } from "../rules/items";
import { VIEW_WIDTH } from "../rules/map";
import { artFile, realArtwork } from "../testing/artwork";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { recordingSurface } from "../testing/surface";
import { createStreetView, VIEW_HEIGHT } from "./street-view";

const ITEM_WIDTH = 12;
const ITEM_HEIGHT = 5;
const MIDDLE = VIEW_WIDTH / 2;
const KINDS: readonly ItemKind[] = ["coin", "banknote", "bottle"];

function hex(red: number, green: number, blue: number): string {
  return `#${[red, green, blue]
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
}

function pixelAt(
  picture: Picture,
  x: number,
  y: number,
): readonly [number, number, number, number] {
  const i = (y * picture.width + x) * 4;
  return [
    picture.data[i],
    picture.data[i + 1],
    picture.data[i + 2],
    picture.data[i + 3],
  ];
}

function expectedNightRgb(
  rgb: readonly [number, number, number],
  nightFile: Picture,
): readonly [number, number, number] {
  for (let col = 2; col < nightFile.width; col++) {
    const [dr, dg, db] = pixelAt(nightFile, col, 0);
    if (dr === rgb[0] && dg === rgb[1] && db === rgb[2]) {
      const [nr, ng, nb] = pixelAt(nightFile, col, 1);
      return [nr, ng, nb];
    }
  }
  const [lr, lg, lb] = pixelAt(nightFile, 1, 1); // lantern
  return [
    Math.round((rgb[0] * lr) / 255),
    Math.round((rgb[1] * lg) / 255),
    Math.round((rgb[2] * lb) / 255),
  ];
}

function drawWithItems(
  artwork: Artwork,
  items: readonly {
    readonly id: number;
    readonly kind: ItemKind;
    readonly x: number;
  }[],
  hour: number,
) {
  const recording = recordingSurface();
  const base = startGame(testConfig, seededRandom());
  const state = {
    ...base,
    time: { ...base.time, hour },
    character: { ...base.character, x: 1000 },
    items,
  };
  createStreetView(recording.surface, testConfig, artwork).draw(state);
  return recording;
}

describe("items from files in the street view", () => {
  const itemsPng = artFile("street/items");
  const nightPng = artFile("colours/night");
  const artwork = realArtwork();

  for (const [column, kind] of KINDS.entries()) {
    for (const [label, hour, isDay] of [
      ["by day", 12, true],
      ["at night", 22, false],
    ] as const) {
      it(`draws ${kind} matching art/street/items.png ${label}`, () => {
        const offset = 40;
        const without = drawWithItems(artwork, [], hour);
        const withItem = drawWithItems(
          artwork,
          [{ id: 1, kind, x: 1000 + offset }],
          hour,
        );
        const left = MIDDLE + offset - Math.floor(ITEM_WIDTH / 2);
        const top = VIEW_HEIGHT - ITEM_HEIGHT;

        for (let py = 0; py < ITEM_HEIGHT; py++) {
          for (let px = 0; px < ITEM_WIDTH; px++) {
            const [r, g, b, a] = pixelAt(
              itemsPng,
              column * ITEM_WIDTH + px,
              py,
            );
            if (a === 0) {
              expect(withItem.at(left + px, top + py)).toBe(
                without.at(left + px, top + py),
              );
            } else {
              const [er, eg, eb] = isDay
                ? [r, g, b]
                : expectedNightRgb([r, g, b], nightPng);
              expect(withItem.at(left + px, top + py)).toBe(hex(er, eg, eb));
            }
          }
        }
      });
    }
  }

  it("draws each clip of a distinct test sheet at its place", () => {
    const colours: Readonly<
      Record<ItemKind, readonly [number, number, number]>
    > = {
      coin: [250, 10, 20],
      banknote: [20, 250, 30],
      bottle: [30, 40, 250],
    };
    const makeClip = (rgb: readonly [number, number, number]): Picture => {
      const data = new Uint8ClampedArray(ITEM_WIDTH * ITEM_HEIGHT * 4);
      for (let i = 0; i < ITEM_WIDTH * ITEM_HEIGHT; i++) {
        data.set([rgb[0], rgb[1], rgb[2], 255], i * 4);
      }
      return { width: ITEM_WIDTH, height: ITEM_HEIGHT, data };
    };
    const clips: Readonly<Record<ItemKind, Picture>> = {
      coin: makeClip(colours.coin),
      banknote: makeClip(colours.banknote),
      bottle: makeClip(colours.bottle),
    };
    const testArtwork: Artwork = {
      clip(sheet, row, column) {
        if (sheet === "street/items") {
          const kind =
            typeof column === "string" ? (column as ItemKind) : KINDS[column];
          return clips[kind];
        }
        if (sheet === "colours/night") {
          const isDay = row === "day" || row === 0;
          return {
            width: 1,
            height: 1,
            data: Uint8ClampedArray.from(
              isDay ? [255, 255, 255, 255] : [128, 128, 128, 255],
            ),
          };
        }
        return artwork.clip(sheet, row, column);
      },
      count(sheet, what) {
        if (sheet === "colours/night") {
          return 2;
        }
        if (sheet !== "street/items") {
          return artwork.count(sheet, what);
        }
        return what === "columns" ? 3 : 1;
      },
    };

    const recording = drawWithItems(
      testArtwork,
      [
        { id: 1, kind: "coin", x: 1030 },
        { id: 2, kind: "banknote", x: 1060 },
        { id: 3, kind: "bottle", x: 1090 },
      ],
      12,
    );
    for (const [kind, offset] of [
      ["coin", 30],
      ["banknote", 60],
      ["bottle", 90],
    ] as const) {
      const left = MIDDLE + offset - Math.floor(ITEM_WIDTH / 2);
      const top = VIEW_HEIGHT - ITEM_HEIGHT;
      const expected = hex(...colours[kind]);
      expect(recording.at(left, top)).toBe(expected);
      expect(recording.at(left + ITEM_WIDTH - 1, top + ITEM_HEIGHT - 1)).toBe(
        expected,
      );
    }
  });
});
