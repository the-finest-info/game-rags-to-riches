import { describe, expect, it } from "vitest";
import type { Artwork, Picture } from "../assets/artwork";
import type { EnemyKind } from "../rules/enemies";
import { type GameState, startGame } from "../rules/game";
import { VIEW_WIDTH } from "../rules/map";
import type { Look, Pedestrian } from "../rules/pedestrians";
import { artFile, realArtwork } from "../testing/artwork";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { recordingSurface } from "../testing/surface";
import { createStreetView, VIEW_HEIGHT } from "./street-view";

const CELL_W = 24;
const CELL_H = 40;
const FEET_Y = 144;
const MIDDLE = VIEW_WIDTH / 2;
const STRIDE = 8;

type Rgba = readonly [number, number, number, number];
type Rgb = readonly [number, number, number];

const HIDDEN: GameState["character"]["activity"] = {
  kind: "inside",
  elapsedMs: 0,
  durationMs: 1000,
  place: "allNightStore",
  traded: false,
  refusal: null,
};

function hex(red: number, green: number, blue: number): string {
  return `#${[red, green, blue]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

function pixelAt(picture: Picture, x: number, y: number): Rgba {
  const i = 4 * (y * picture.width + x);
  return [
    picture.data[i],
    picture.data[i + 1],
    picture.data[i + 2],
    picture.data[i + 3],
  ];
}

function rgbEqual(a: Rgb, b: Rgb): boolean {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

function expectedNight(rgb: Rgb, nightFile: Picture): Rgb {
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

function outfitFileOf({ appearance, city, sex }: Look): string {
  if (appearance === "nightlife") {
    const style =
      city === "South City"
        ? "bold"
        : city === "North City"
          ? "elegant"
          : "party";
    return `people/outfits/nightlife-${style}-${sex}`;
  }
  const prefix = appearance === "blueCollar" ? "blue-collar" : appearance;
  return `people/outfits/${prefix}-${sex}`;
}

function colourFilesOf({ appearance, city, sex }: Look): {
  readonly hair: string;
  readonly top: string;
  readonly bottom?: string;
} {
  const hair = appearance === "punk" ? "colours/loud-clothes" : "colours/hairs";
  switch (appearance) {
    case "homeless":
      return {
        hair,
        top: "colours/worn-clothes",
        bottom: "colours/worn-trousers",
      };
    case "blueCollar":
      return { hair, top: "colours/clothes", bottom: "colours/dungarees" };
    case "casual":
      return { hair, top: "colours/clothes", bottom: "colours/clothes" };
    case "business":
      return sex === "woman"
        ? { hair, top: "colours/clothes", bottom: "colours/clothes" }
        : { hair, top: "colours/clothes" };
    case "punk":
      return {
        hair,
        top: "colours/punk-clothes",
        bottom: "colours/loud-clothes",
      };
    case "nightlife":
      if (city === "South City") {
        return {
          hair,
          top: "colours/loud-clothes",
          bottom: "colours/loud-clothes",
        };
      }
      if (city === "North City") {
        return sex === "woman"
          ? { hair, top: "colours/evening-clothes" }
          : { hair, top: "colours/dinner-jackets" };
      }
      return sex === "woman"
        ? { hair, top: "colours/loud-clothes" }
        : { hair, top: "colours/clothes", bottom: "colours/loud-clothes" };
  }
}

function makeLook(overrides: Partial<Look> = {}): Look {
  return {
    appearance: "casual",
    city: "South City",
    sex: "man",
    isBearded: false,
    hasHelmet: false,
    outfit: 0,
    hairStyle: 0,
    beardStyle: 0,
    hatStyle: 0,
    skin: 0,
    hair: 0,
    top: 0,
    bottom: 0,
    ...overrides,
  };
}

function makePedestrian(overrides: Partial<Pedestrian> = {}): Pedestrian {
  return {
    x: 1040,
    facing: "right",
    speedPixelsPerSecond: 40,
    depth: 0,
    tallerPixels: 0,
    look: makeLook(),
    ...overrides,
  };
}

describe("pedestrians from parts in the street view", () => {
  const artwork = realArtwork();
  const fileCache = new Map<string, Picture>();
  const getFile = (name: string): Picture => {
    let found = fileCache.get(name);
    if (!found) {
      found = artFile(name);
      fileCache.set(name, found);
    }
    return found;
  };
  const keysPng = getFile("colours/keys");
  const nightPng = getFile("colours/night");
  const keyRgb = (col: number): Rgb => {
    const [r, g, b] = pixelAt(keysPng, col, 0);
    return [r, g, b];
  };
  const ERASE = keyRgb(0);
  const KEY_SLOTS: readonly {
    readonly slot: "skin" | "hair" | "top" | "bottom";
    readonly light: Rgb;
    readonly shade: Rgb;
  }[] = [
    { slot: "skin", light: keyRgb(1), shade: keyRgb(2) },
    { slot: "hair", light: keyRgb(3), shade: keyRgb(4) },
    { slot: "top", light: keyRgb(5), shade: keyRgb(6) },
    { slot: "bottom", light: keyRgb(7), shade: keyRgb(8) },
  ];

  function expectedPedestrian(
    pedestrian: Pedestrian,
    isDay: boolean,
  ): {
    readonly width: number;
    readonly height: number;
    readonly at: (x: number, y: number) => string | undefined;
  } {
    const { look, x: position, facing, tallerPixels } = pedestrian;
    const outfitFile = outfitFileOf(look);
    const colourFiles = colourFilesOf(look);
    const hairFile =
      look.appearance === "punk" ? "people/punk-hair" : "people/hair";
    const hatFile =
      look.appearance === "homeless"
        ? "people/woollen-hats"
        : look.appearance === "blueCollar" && look.hasHelmet
          ? "people/helmets"
          : undefined;

    const pickColour = (file: string, value: number): readonly [Rgb, Rgb] => {
      const png = getFile(file);
      const row = Math.floor(value * png.height);
      const [lr, lg, lb] = pixelAt(png, 0, row);
      const [sr, sg, sb] = pixelAt(png, 1, row);
      return [
        [lr, lg, lb],
        [sr, sg, sb],
      ];
    };
    const skinPair = pickColour("colours/skins", look.skin);
    const hairPair = pickColour(colourFiles.hair, look.hair);
    const topPair = pickColour(colourFiles.top, look.top);
    const bottomPair = colourFiles.bottom
      ? pickColour(colourFiles.bottom, look.bottom)
      : undefined;

    const layerDefs: {
      readonly file: string;
      readonly row: number;
      readonly replacements: Partial<
        Record<"skin" | "hair" | "top" | "bottom", readonly [Rgb, Rgb]>
      >;
    }[] = [
      {
        file: outfitFile,
        row: Math.floor(look.outfit * (getFile(outfitFile).height / CELL_H)),
        replacements: {
          skin: skinPair,
          top: topPair,
          ...(bottomPair ? { bottom: bottomPair } : {}),
        },
      },
      {
        file: "people/heads",
        row: look.sex === "woman" ? 0 : 1,
        replacements: { skin: skinPair },
      },
      ...(look.sex === "man" && look.isBearded
        ? [
            {
              file: "people/beards",
              row: Math.floor(
                look.beardStyle * (getFile("people/beards").height / CELL_H),
              ),
              replacements: { hair: hairPair },
            },
          ]
        : []),
      {
        file: hairFile,
        row: Math.floor(look.hairStyle * (getFile(hairFile).height / CELL_H)),
        replacements: { hair: hairPair },
      },
      ...(hatFile
        ? [
            {
              file: hatFile,
              row: Math.floor(
                look.hatStyle * (getFile(hatFile).height / CELL_H),
              ),
              replacements: {},
            },
          ]
        : []),
    ];

    const maxFrames = Math.max(
      ...layerDefs.map(({ file }) => getFile(file).width / CELL_W),
    );
    const frame = Math.floor(position / STRIDE) % maxFrames;

    // Steps 1 & 2: replace key colours per layer, then composite with erase.
    const composed: (Rgb | undefined)[][] = Array.from({ length: CELL_H }, () =>
      new Array<Rgb | undefined>(CELL_W).fill(undefined),
    );
    for (const { file, row, replacements } of layerDefs) {
      const png = getFile(file);
      const cols = png.width / CELL_W;
      const col = cols === 1 ? 0 : frame;
      for (let y = 0; y < CELL_H; y++) {
        for (let x = 0; x < CELL_W; x++) {
          const [r, g, b, a] = pixelAt(png, col * CELL_W + x, row * CELL_H + y);
          if (a === 0) continue;
          const raw: Rgb = [r, g, b];
          if (rgbEqual(raw, ERASE)) {
            composed[y][x] = undefined;
            continue;
          }
          let out: Rgb = raw;
          for (const { slot, light, shade } of KEY_SLOTS) {
            const pair = replacements[slot];
            if (!pair) continue;
            if (rgbEqual(raw, light)) {
              out = pair[0];
              break;
            }
            if (rgbEqual(raw, shade)) {
              out = pair[1];
              break;
            }
          }
          composed[y][x] = out;
        }
      }
    }

    // Step 3: stretch body (row 20) and legs (row 34).
    const bodyDelta = Math.trunc(tallerPixels / 2);
    const legsDelta = tallerPixels - bodyDelta;
    const stretched: (Rgb | undefined)[][] = [];
    for (let y = 0; y < CELL_H; y++) {
      if (bodyDelta < 0 && y >= 20 && y < 20 - bodyDelta) continue;
      if (legsDelta < 0 && y >= 34 && y < 34 - legsDelta) continue;
      stretched.push(composed[y]);
      if (bodyDelta > 0 && y === 20) {
        for (let k = 0; k < bodyDelta; k++) stretched.push(composed[y]);
      }
      if (legsDelta > 0 && y === 34) {
        for (let k = 0; k < legsDelta; k++) stretched.push(composed[y]);
      }
    }

    // Steps 4 & 5: mirror and night.
    const height = stretched.length;
    const grid = new Array<string | undefined>(CELL_W * height).fill(undefined);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < CELL_W; x++) {
        const srcX = facing === "left" ? CELL_W - 1 - x : x;
        const pixel = stretched[y][srcX];
        if (pixel) {
          const final = isDay ? pixel : expectedNight(pixel, nightPng);
          grid[y * CELL_W + x] = hex(...final);
        }
      }
    }
    return { width: CELL_W, height, at: (x, y) => grid[y * CELL_W + x] };
  }

  function draw(
    pedestrians: readonly Pedestrian[],
    hour = 12,
    art: Artwork = artwork,
    extra: Partial<GameState> = {},
  ) {
    const recording = recordingSurface();
    const state = startGame(testConfig, seededRandom());
    createStreetView(recording.surface, testConfig, art).draw({
      ...state,
      time: { ...state.time, hour },
      character: { x: 1000, facing: "right", activity: HIDDEN },
      pedestrians,
      items: [],
      ...extra,
    });
    return recording;
  }

  function expectMatches(pedestrian: Pedestrian, hour: number) {
    const without = draw([], hour);
    const shown = draw([pedestrian], hour);
    const expected = expectedPedestrian(pedestrian, hour >= 7 && hour < 20);
    const dx = pedestrian.x - 1000;
    const left = MIDDLE + dx - Math.floor(expected.width / 2);
    const top = FEET_Y + pedestrian.depth - expected.height;

    for (let y = 0; y < expected.height; y++) {
      for (let px = 0; px < expected.width; px++) {
        expect(shown.at(left + px, top + y), `${px},${y}`).toBe(
          expected.at(px, y) ?? without.at(left + px, top + y),
        );
      }
    }
  }

  const allStyles: readonly {
    readonly label: string;
    readonly look: Look;
  }[] = [
    {
      label: "homeless woman",
      look: makeLook({ appearance: "homeless", sex: "woman" }),
    },
    {
      label: "homeless man bearded",
      look: makeLook({ appearance: "homeless", sex: "man", isBearded: true }),
    },
    {
      label: "blue-collar woman with helmet",
      look: makeLook({
        appearance: "blueCollar",
        sex: "woman",
        hasHelmet: true,
      }),
    },
    {
      label: "blue-collar man no helmet",
      look: makeLook({
        appearance: "blueCollar",
        sex: "man",
        hasHelmet: false,
      }),
    },
    {
      label: "casual woman",
      look: makeLook({ appearance: "casual", sex: "woman" }),
    },
    {
      label: "casual man",
      look: makeLook({ appearance: "casual", sex: "man" }),
    },
    {
      label: "business woman",
      look: makeLook({ appearance: "business", sex: "woman" }),
    },
    {
      label: "business man",
      look: makeLook({ appearance: "business", sex: "man" }),
    },
    {
      label: "punk woman",
      look: makeLook({ appearance: "punk", sex: "woman" }),
    },
    {
      label: "punk man bearded",
      look: makeLook({ appearance: "punk", sex: "man", isBearded: true }),
    },
    {
      label: "nightlife bold woman",
      look: makeLook({
        appearance: "nightlife",
        city: "South City",
        sex: "woman",
      }),
    },
    {
      label: "nightlife bold man",
      look: makeLook({
        appearance: "nightlife",
        city: "South City",
        sex: "man",
      }),
    },
    {
      label: "nightlife party woman (West)",
      look: makeLook({
        appearance: "nightlife",
        city: "West City",
        sex: "woman",
      }),
    },
    {
      label: "nightlife party man (East)",
      look: makeLook({
        appearance: "nightlife",
        city: "East City",
        sex: "man",
      }),
    },
    {
      label: "nightlife elegant woman",
      look: makeLook({
        appearance: "nightlife",
        city: "North City",
        sex: "woman",
      }),
    },
    {
      label: "nightlife elegant man",
      look: makeLook({
        appearance: "nightlife",
        city: "North City",
        sex: "man",
      }),
    },
  ];

  it.each(allStyles)(
    "draws $label matching the files by day and at night",
    ({ look }) => {
      // Each number differs from the others, so that none can be taken for another.
      const mixed = { skin: 0.9, hair: 0.1, top: 0.4, bottom: 0.7 };
      for (const hour of [12, 22]) {
        expectMatches(makePedestrian({ look }), hour);
        expectMatches(makePedestrian({ look: { ...look, ...mixed } }), hour);
      }
    },
  );

  it("matches the files at both ends of every variant and colour range", () => {
    for (const value of [0, 0.9999]) {
      const look = makeLook({
        appearance: "blueCollar",
        sex: "man",
        isBearded: true,
        hasHelmet: true,
        outfit: value,
        hairStyle: value,
        beardStyle: value,
        hatStyle: value,
        skin: value,
        hair: value,
        top: value,
        bottom: value,
      });
      expectMatches(makePedestrian({ look }), 12);
    }
  });

  it("matches the files in both directions and across walking positions", () => {
    for (const facing of ["right", "left"] as const) {
      for (const x of [1040, 1048]) {
        expectMatches(makePedestrian({ x, facing }), 12);
      }
    }
  });

  it.each([-4, -3, -2, -1, 0, 1, 2, 3, 4])(
    "matches the files at tallerPixels = %i",
    (tallerPixels) => {
      expectMatches(makePedestrian({ tallerPixels }), 12);
    },
  );

  it.each([12, 22])(
    "tells every appearance of both sexes and nightlife styles apart from each other, character and enemies at %d o'clock",
    (hour) => {
      const base = draw([], hour);
      const diffSig = (recording: ReturnType<typeof draw>) => {
        const parts: string[] = [];
        for (let y = 0; y < VIEW_HEIGHT; y++) {
          for (let x = 0; x < VIEW_WIDTH; x++) {
            const c = recording.at(x, y);
            if (c && c !== base.at(x, y)) {
              parts.push(`${x},${y},${c}`);
            }
          }
        }
        return parts.join("|");
      };

      const reserved = new Set<string>([
        diffSig(
          draw([], hour, artwork, {
            character: {
              x: 1000,
              facing: "right",
              activity: { kind: "standing" },
            },
            player: {
              ...startGame(testConfig, seededRandom()).player,
              haircutUntilDay: 0,
            },
          }),
        ),
        diffSig(
          draw([], hour, artwork, {
            character: {
              x: 1000,
              facing: "right",
              activity: { kind: "standing" },
            },
            player: {
              ...startGame(testConfig, seededRandom()).player,
              haircutUntilDay: 5,
            },
          }),
        ),
        ...(["robber", "police", "taxCollector"] as readonly EnemyKind[]).map(
          (kind) =>
            diffSig(
              draw([], hour, artwork, {
                enemies: [
                  {
                    kind,
                    x: 1000,
                    facing: "right",
                    mode: "chasing",
                    chasedMs: 0,
                    hasChased: true,
                  },
                ],
              }),
            ),
        ),
      ]);

      const seen = new Set<string>();
      for (const { label, look } of allStyles) {
        const sig = diffSig(draw([makePedestrian({ x: 1000, look })], hour));
        expect(sig.length, label).toBeGreaterThan(0);
        expect(reserved.has(sig), `${label} vs reserved`).toBe(false);
        expect(seen.has(sig), `${label} duplicate`).toBe(false);
        seen.add(sig);
      }
    },
  );

  it.each([
    { sheet: "people/outfits/casual-man", look: { outfit: 0.9999 } },
    { sheet: "people/hair", look: { hairStyle: 0.9999 } },
    {
      sheet: "people/beards",
      look: { isBearded: true, beardStyle: 0.9999 },
    },
    {
      sheet: "people/punk-hair",
      look: { appearance: "punk", hairStyle: 0.9999 },
    },
    {
      sheet: "people/woollen-hats",
      look: { appearance: "homeless", hatStyle: 0.9999 },
    },
    {
      sheet: "people/helmets",
      look: { appearance: "blueCollar", hasHelmet: true, hatStyle: 0.9999 },
    },
  ] as const)(
    "shows an additional variant in $sheet without code changes",
    ({ sheet: changed, look }) => {
      const rows = artwork.count(changed, "rows");
      const size = { width: CELL_W, height: CELL_H };
      const empty: Picture = {
        ...size,
        data: new Uint8ClampedArray(CELL_W * CELL_H * 4),
      };
      const extra: Picture = { ...size, data: empty.data.slice() };
      extra.data.set([250, 10, 10, 255], 0);
      const extended: Artwork = {
        count: (sheet, what) =>
          artwork.count(sheet, what) +
          (sheet === changed && what === "rows" ? 1 : 0),
        // Nobody else is drawn, so that no other part can cover the pixel.
        clip: (sheet, row, column) =>
          sheet === changed && row === rows
            ? extra
            : sheet.startsWith("people/")
              ? empty
              : artwork.clip(sheet, row, column),
      };
      const cornerOf = (shown: Look) =>
        draw([makePedestrian({ look: shown })], 12, extended).at(
          MIDDLE + 40 - CELL_W / 2,
          FEET_Y - CELL_H,
        );
      expect(cornerOf(makeLook(look))).toBe(hex(250, 10, 10));
      const others = { outfit: 0, hairStyle: 0, beardStyle: 0, hatStyle: 0 };
      expect(cornerOf(makeLook({ ...look, ...others }))).not.toBe(
        hex(250, 10, 10),
      );
    },
  );
});
