import { describe, expect, it } from "vitest";
import { silentMp3 } from "../../src/testing/sound-folder";
import { isMp3 } from "./mp3";

function id3Tag(payloadLength: number): Buffer {
  const header = Buffer.alloc(10);
  header.write("ID3", 0, "latin1");
  header[3] = 3; // ID3v2.3
  header[4] = 0;
  header[5] = 0;
  header[6] = (payloadLength >> 21) & 0x7f;
  header[7] = (payloadLength >> 14) & 0x7f;
  header[8] = (payloadLength >> 7) & 0x7f;
  header[9] = payloadLength & 0x7f;
  return Buffer.concat([header, Buffer.alloc(payloadLength, 0x41)]);
}

describe("isMp3", () => {
  it("accepts valid MPEG 1 Layer III frames with or without an ID3 tag", () => {
    expect(isMp3(new Uint8Array(silentMp3(1)))).toBe(true);
    expect(isMp3(new Uint8Array(silentMp3(5)))).toBe(true);

    const withId3 = Buffer.concat([id3Tag(150), silentMp3(2)]);
    expect(isMp3(new Uint8Array(withId3))).toBe(true);

    // ID3v2.4 can have a footer of 10 bytes, which its size leaves out.
    const tag = id3Tag(150);
    tag[3] = 4;
    tag[5] = 0x10;
    const withFooter = Buffer.concat([tag, Buffer.alloc(10), silentMp3(2)]);
    expect(isMp3(new Uint8Array(withFooter))).toBe(true);
  });

  it("refuses empty, truncated, non-MP3 and invalid-header files", () => {
    expect(isMp3(new Uint8Array(0))).toBe(false);
    expect(isMp3(new Uint8Array([0xff, 0xfb, 0x90]))).toBe(false);
    expect(isMp3(new TextEncoder().encode("not an mp3 file at all"))).toBe(
      false,
    );

    // Truncated first frame (417 bytes expected).
    const full = silentMp3(1);
    expect(isMp3(new Uint8Array(full.subarray(0, full.length - 1)))).toBe(
      false,
    );

    // Layer II (bits 18..17 = 10 -> 0xfd instead of 0xfb).
    const layer2 = Buffer.from(full);
    layer2[1] = 0xfd;
    expect(isMp3(new Uint8Array(layer2))).toBe(false);

    // Invalid bitrate (1111 -> 0xf0).
    const badBitrate = Buffer.from(full);
    badBitrate[2] = 0xf0;
    expect(isMp3(new Uint8Array(badBitrate))).toBe(false);

    // Free bitrate (0000 -> 0x00).
    const freeBitrate = Buffer.from(full);
    freeBitrate[2] = 0x00;
    expect(isMp3(new Uint8Array(freeBitrate))).toBe(false);

    // Reserved sample rate (bits 3..2 = 11 -> 0x9c).
    const badRate = Buffer.from(full);
    badRate[2] = 0x9c;
    expect(isMp3(new Uint8Array(badRate))).toBe(false);

    // ID3 tag claiming more bytes than the file has.
    const cutId3 = id3Tag(200).subarray(0, 50);
    expect(isMp3(new Uint8Array(cutId3))).toBe(false);

    // A size with a bit that has to be 0.
    const badSize = id3Tag(0);
    badSize[9] = 0x80;
    expect(isMp3(new Uint8Array(Buffer.concat([badSize, silentMp3(2)])))).toBe(
      false,
    );

    // Valid ID3 tag followed by garbage.
    const id3Garbage = Buffer.concat([
      id3Tag(20),
      Buffer.from("not an mp3 frame"),
    ]);
    expect(isMp3(new Uint8Array(id3Garbage))).toBe(false);
  });

  it.each([
    // 144 * 128,000 / 44,100 = 417, and one more with padding.
    ["MPEG 1 with padding", [0xff, 0xfb, 0x92, 0xc4], 418],
    // 72 * 64,000 / 22,050 = 208.
    ["MPEG 2", [0xff, 0xf3, 0x80, 0xc4], 208],
    // 72 * 64,000 / 11,025 = 417.
    ["MPEG 2.5", [0xff, 0xe3, 0x80, 0xc4], 417],
  ])("knows the length of a frame of %s", (_, header, length) => {
    const frame = new Uint8Array(length);
    frame.set(header);
    expect(isMp3(frame)).toBe(true);
    expect(isMp3(frame.subarray(0, length - 1))).toBe(false);
  });
});
