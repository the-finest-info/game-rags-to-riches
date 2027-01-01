import type { Picture } from "../assets/artwork";

/** All that the street view needs of the canvas. */
export interface Surface {
  /** Draws the opaque pixels; whole pixels, x and y are the upper left corner. */
  draw(picture: Picture, x: number, y: number): void;
  /** For what is not yet drawn from files; goes away with US-11.4. */
  fill(
    colour: string,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void;
}

/**
 * Sets the size of the canvas to that of the street view; throws an Error if it has no context "2d".
 * For each picture it makes one small canvas with the ownerDocument of the canvas, fills it with
 * createImageData and putImageData, keeps it, and draws it with drawImage(small, x, y).
 */
export function canvasSurface(canvas: HTMLCanvasElement): Surface {
  throw new Error("not written yet");
}
