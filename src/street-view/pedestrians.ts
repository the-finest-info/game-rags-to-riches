import type { KeyColour, SheetName } from "../assets/sheets";
import type { CityName } from "../rules/cities";
import type { Look, Pedestrian } from "../rules/pedestrians";
import { frameAt, type Layer, type Stage, variantOf } from "./figure";
import { standOn } from "./surface";

/** A file of clothes with the files of their colours. */
interface Outfit {
  readonly sheet: SheetName;
  readonly top: SheetName;
  /** Missing if only the first colour changes. */
  readonly bottom?: SheetName;
}

type Outfits = Readonly<Record<Look["sex"], Outfit>>;

const CLOTHES = "colours/clothes";
const LOUD = "colours/loud-clothes";

const bold: Outfits = {
  woman: {
    sheet: "people/outfits/nightlife-bold-woman",
    top: LOUD,
    bottom: LOUD,
  },
  man: { sheet: "people/outfits/nightlife-bold-man", top: LOUD, bottom: LOUD },
};

const party: Outfits = {
  woman: { sheet: "people/outfits/nightlife-party-woman", top: LOUD },
  // The second colour is that of the shirt.
  man: {
    sheet: "people/outfits/nightlife-party-man",
    top: CLOTHES,
    bottom: LOUD,
  },
};

const elegant: Outfits = {
  woman: {
    sheet: "people/outfits/nightlife-elegant-woman",
    top: "colours/evening-clothes",
  },
  man: {
    sheet: "people/outfits/nightlife-elegant-man",
    top: "colours/dinner-jackets",
  },
};

/** The higher the level of the city, the more elegant. */
const nightlife: Readonly<Record<CityName, Outfits>> = {
  "South City": bold,
  "West City": party,
  "East City": party,
  "North City": elegant,
};

const WORN = {
  top: "colours/worn-clothes",
  bottom: "colours/worn-trousers",
} as const;
const WORK = { top: CLOTHES, bottom: "colours/dungarees" } as const;
const PUNK = { top: "colours/punk-clothes", bottom: LOUD } as const;

const outfits: Readonly<
  Record<Exclude<Look["appearance"], "nightlife">, Outfits>
> = {
  homeless: {
    woman: { sheet: "people/outfits/homeless-woman", ...WORN },
    man: { sheet: "people/outfits/homeless-man", ...WORN },
  },
  blueCollar: {
    woman: { sheet: "people/outfits/blue-collar-woman", ...WORK },
    man: { sheet: "people/outfits/blue-collar-man", ...WORK },
  },
  casual: {
    woman: {
      sheet: "people/outfits/casual-woman",
      top: CLOTHES,
      bottom: CLOTHES,
    },
    man: { sheet: "people/outfits/casual-man", top: CLOTHES, bottom: CLOTHES },
  },
  business: {
    woman: {
      sheet: "people/outfits/business-woman",
      top: CLOTHES,
      bottom: CLOTHES,
    },
    man: { sheet: "people/outfits/business-man", top: CLOTHES },
  },
  punk: {
    woman: { sheet: "people/outfits/punk-woman", ...PUNK },
    man: { sheet: "people/outfits/punk-man", ...PUNK },
  },
};

function hatOf({ appearance, hasHelmet }: Look): SheetName | undefined {
  if (appearance === "homeless") {
    return "people/woollen-hats";
  }
  return hasHelmet ? "people/helmets" : undefined;
}

/** What a pedestrian is composed of, from back to front (TS-3.3). */
function layersOf(look: Look, { artwork }: Stage): readonly Layer[] {
  const { appearance, city, sex } = look;
  const outfit = (
    appearance === "nightlife" ? nightlife[city] : outfits[appearance]
  )[sex];
  const isPunk = appearance === "punk";
  const hat = hatOf(look);

  const layer = (
    sheet: SheetName,
    value: number,
    colours: Partial<Record<KeyColour, readonly [SheetName, number]>> = {},
  ): Layer => ({ sheet, row: variantOf(artwork, sheet, value), colours });
  const colour = (sheet: SheetName, value: number) =>
    [sheet, variantOf(artwork, sheet, value)] as const;

  const skin = colour("colours/skins", look.skin);
  const hair = colour(isPunk ? LOUD : "colours/hairs", look.hair);
  return [
    layer(outfit.sheet, look.outfit, {
      skin,
      top: colour(outfit.top, look.top),
      ...(outfit.bottom && { bottom: colour(outfit.bottom, look.bottom) }),
    }),
    { sheet: "people/heads", row: sex, colours: { skin } },
    ...(look.isBearded
      ? [layer("people/beards", look.beardStyle, { hair })]
      : []),
    layer(isPunk ? "people/punk-hair" : "people/hair", look.hairStyle, {
      hair,
    }),
    ...(hat ? [layer(hat, look.hatStyle)] : []),
  ];
}

/** Draws a pedestrian with its middle at x and its feet above y. */
export function drawPedestrian(
  stage: Stage,
  { x: position, facing, tallerPixels, look }: Pedestrian,
  x: number,
  y: number,
): void {
  const { surface, artwork, figures, isDay } = stage;
  const layers = layersOf(look, stage);
  const sheets = layers.map(({ sheet }) => sheet);
  const picture = figures.picture(layers, {
    frame: frameAt(artwork, sheets, position),
    isMirrored: facing === "left",
    tallerPixels,
    lean: 0,
    isDay,
  });
  standOn(surface, picture, x, y);
}
