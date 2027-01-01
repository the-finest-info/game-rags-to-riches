import type { Artwork, Picture } from "./artwork";
import type { Light } from "./sheets";

const SHEET = "colours/night";
/** The columns before the exceptions. */
const LIGHTS = { moon: 0, lantern: 1 } as const;
const FIRST_EXCEPTION = 2;

/** The picture in the colours of the night (TS-3.3); the given one is not changed. */
export function atNight(
  picture: Picture,
  light: Light,
  artwork: Pick<Artwork, "clip" | "count">,
): Picture {
  if (light === "none") {
    return picture;
  }
  const colour = (row: "day" | "night", column: number) =>
    artwork.clip(SHEET, row, column).data;
  const exceptions = new Map<number, Uint8ClampedArray>();
  for (let i = FIRST_EXCEPTION; i < artwork.count(SHEET, "columns"); i++) {
    exceptions.set(keyOf(colour("day", i), 0), colour("night", i));
  }
  const factors = colour("night", LIGHTS[light]);
  const data = picture.data.slice();
  for (let at = 0; at < data.length; at += 4) {
    if (data[at + 3] === 0) {
      continue;
    }
    const exception = exceptions.get(keyOf(data, at));
    for (let i = at; i < at + 3; i++) {
      data[i] = exception
        ? exception[i - at]
        : Math.round((data[i] * factors[i - at]) / 255);
    }
  }
  return { ...picture, data };
}

function keyOf(data: Uint8ClampedArray, at: number): number {
  return (data[at] << 16) | (data[at + 1] << 8) | data[at + 2];
}
