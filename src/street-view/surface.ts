import type { Picture } from "../assets/artwork";
import { VIEW_WIDTH } from "../rules/map";

export const VIEW_HEIGHT = 152;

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
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  const context = contextOf(canvas);
  const canvases = new WeakMap<Picture, HTMLCanvasElement>();

  const canvasOf = (picture: Picture): HTMLCanvasElement => {
    let small = canvases.get(picture);
    if (!small) {
      small = canvas.ownerDocument.createElement("canvas");
      small.width = picture.width;
      small.height = picture.height;
      const smallContext = contextOf(small);
      const pixels = smallContext.createImageData(
        picture.width,
        picture.height,
      );
      pixels.data.set(picture.data);
      smallContext.putImageData(pixels, 0, 0);
      canvases.set(picture, small);
    }
    return small;
  };

  return {
    draw(picture, x, y) {
      context.drawImage(canvasOf(picture), x, y);
    },
    fill(colour, x, y, width, height) {
      context.fillStyle = colour;
      context.fillRect(x, y, width, height);
    },
  };
}

/** Draws a picture with its middle at x and its last row above bottom. */
export function standOn(
  surface: Surface,
  picture: Picture,
  x: number,
  bottom: number,
): void {
  const left = x - Math.floor(picture.width / 2);
  surface.draw(picture, left, bottom - picture.height);
}

function contextOf(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("the browser cannot draw on a canvas");
  }
  return context;
}
