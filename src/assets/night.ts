import type { Artwork, Picture } from "./artwork";
import type { Light } from "./sheets";

/** The picture in the colours of the night (TS-3.3); the given one is not changed. */
export function atNight(
  picture: Picture,
  light: Light,
  artwork: Pick<Artwork, "clip" | "count">,
): Picture {
  throw new Error("not written yet");
}
