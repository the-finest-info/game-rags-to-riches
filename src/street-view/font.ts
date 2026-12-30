/** Letters of 3 × 5 pixels, row by row; made for this project. */
const LETTERS: Readonly<Record<string, string>> = {
  A: "010101111101101",
  B: "110101110101110",
  C: "011100100100011",
  D: "110101101101110",
  E: "111100110100111",
  F: "111100110100100",
  G: "011100101101011",
  H: "101101111101101",
  I: "111010010010111",
  J: "001001001101010",
  K: "101101110101101",
  L: "100100100100111",
  M: "101111111101101",
  N: "110101101101101",
  O: "010101101101010",
  P: "110101110100100",
  Q: "010101101111011",
  R: "110101110101101",
  S: "011100010001110",
  T: "111010010010010",
  U: "101101101101111",
  V: "101101101101010",
  W: "101101111111101",
  X: "101101010101101",
  Y: "101101010010010",
  Z: "111001010100111",
  0: "111101101101111",
  1: "010110010010111",
  2: "110001010100111",
  3: "110001010001110",
  4: "101101111001001",
  5: "111100110001110",
  6: "011100111101111",
  7: "111001010010010",
  8: "111101111101111",
  9: "111101111001110",
  $: "011110010011110",
  "-": "000000111000000",
  "%": "101001010100101",
  ".": "000000000000010",
  "←": "001011111011001",
  "→": "100110111110100",
  " ": "000000000000000",
};

const WIDTH = 3;
const HEIGHT = 5;

type Fill = (x: number, y: number, width: number, height: number) => void;

export function textWidth(text: string, size: number): number {
  return (text.length * (WIDTH + 1) - 1) * size;
}

export function drawText(
  fill: Fill,
  text: string,
  x: number,
  y: number,
  size: number,
): void {
  [...text].forEach((letter, index) => {
    const pixels = LETTERS[letter];
    if (!pixels) {
      throw new Error(`the font has no letter "${letter}"`);
    }
    for (let i = 0; i < WIDTH * HEIGHT; i++) {
      if (pixels[i] === "1") {
        const column = index * (WIDTH + 1) + (i % WIDTH);
        const row = Math.floor(i / WIDTH);
        fill(x + column * size, y + row * size, size, size);
      }
    }
  });
}
