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
export interface Sprite<C extends string = Colour> {
  readonly rows: readonly string[];
  readonly colours: Readonly<Record<string, C | undefined>>;
}

/**
 * Draws a sprite with its middle at x and its last row above bottom. A leaning one stands on its last
 * row, and its first row is moved by lean, to the left if that is negative.
 */
export function drawSprite<C extends string = Colour>(
  fill: Fill,
  { rows, colours }: Sprite<C>,
  palette: Readonly<Record<C, string>>,
  x: number,
  bottom: number,
  mirrored = false,
  lean = 0,
): void {
  rows.forEach((row, index) => {
    // From 0 for the last row to nearly 1 for the first.
    const height = 1 - (index + 1) / rows.length;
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
