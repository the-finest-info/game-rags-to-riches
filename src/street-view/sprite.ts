import type { Palette } from "./palette";

/** A colour of the palette that is used by itself, not by a building. */
export type Colour = Exclude<keyof Palette, "walls">;

export type Fill = (
  colour: string,
  x: number,
  y: number,
  width: number,
  height: number,
) => void;

/** A picture as rows of letters, each letter a colour; "." and letters without a colour are nothing. */
export interface Sprite {
  readonly rows: readonly string[];
  readonly colours: Readonly<Record<string, Colour | undefined>>;
}

/**
 * Draws a sprite with its middle at x and its last row above bottom. A leaning one stands on its last
 * row, and its first row is moved by lean, to the left if that is negative.
 */
export function drawSprite(
  fill: Fill,
  { rows, colours }: Sprite,
  palette: Palette,
  x: number,
  bottom: number,
  mirrored = false,
  lean = 0,
): void {
  rows.forEach((row, index) => {
    const height = (rows.length - 1 - index) / (rows.length - 1);
    const shift = Math.sign(lean) * Math.round(Math.abs(lean) * height);
    const left = x - Math.floor(row.length / 2) + shift;
    [...row].forEach((letter, column) => {
      const colour = colours[letter];
      if (colour) {
        const offset = mirrored ? row.length - 1 - column : column;
        fill(
          palette[colour],
          left + offset,
          bottom - rows.length + index,
          1,
          1,
        );
      }
    });
  });
}
