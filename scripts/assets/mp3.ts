/** In kbit a second by version and the four bits of the header; 0 is not allowed. */
const KBITS = {
  mpeg1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0],
  mpeg2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
} as const;
/** Samples a second of MPEG 1; MPEG 2 has the half, MPEG 2.5 a quarter. */
const RATES = [44_100, 48_000, 32_000];
const LAYER_III = 1;
/** The value of the header for each version, and by what the rate is divided. */
const DIVISORS: Readonly<Record<number, number | undefined>> = {
  0: 4,
  2: 2,
  3: 1,
};

/** Whether the file begins with a complete, valid frame of MPEG layer III, if need be behind title and artist (ID3). */
export function isMp3(file: Uint8Array): boolean {
  const start = endOfTag(file);
  const length = frameLength(file.subarray(start, start + 4));
  return length !== undefined && start + length <= file.length;
}

/** Where the first frame has to begin. */
function endOfTag(file: Uint8Array): number {
  if (String.fromCharCode(...file.subarray(0, 3)) !== "ID3") {
    return 0;
  }
  const sizes = file.subarray(6, 10);
  // Each byte of the size has seven bits only.
  if (sizes.some((byte) => byte > 127)) {
    return file.length;
  }
  const size = sizes.reduce((sum, byte) => sum * 128 + byte, 0);
  const hasFooter = (file[5] & 16) !== 0;
  return 10 + size + (hasFooter ? 10 : 0);
}

/** In bytes with the header; undefined if the header is not valid. */
function frameLength(header: Uint8Array): number | undefined {
  const [first, second, third] = header;
  if (header.length < 4 || first !== 0xff || second >> 5 !== 7) {
    return undefined;
  }
  const divisor = DIVISORS[(second >> 3) & 3];
  const rate = RATES[(third >> 2) & 3];
  if (!divisor || !rate || ((second >> 1) & 3) !== LAYER_III) {
    return undefined;
  }
  const kbits = KBITS[divisor === 1 ? "mpeg1" : "mpeg2"][third >> 4];
  if (kbits === 0) {
    return undefined;
  }
  const bytes = ((divisor === 1 ? 144 : 72) * kbits * 1000) / (rate / divisor);
  const padding = (third >> 1) & 1;
  return Math.floor(bytes) + padding;
}
