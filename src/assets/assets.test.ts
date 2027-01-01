import { describe, expect, it } from "vitest";
import type { Picture } from "./artwork";
import { wavOf } from "../testing/sound-folder";
import { SOUNDS } from "./sounds";
import { AssetError, type AssetFiles, loadAssets } from "./assets";

const SOUND_NAMES = Object.keys(SOUNDS);

const FILES: AssetFiles = {
  artwork: "/assets/artwork-12345678.png",
  // Only what the test asks for.
  artworkIndex: {
    "street/items": {
      x: 2,
      y: 0,
      cell: { width: 12, height: 5 },
      columns: 3,
      rows: 1,
    },
  } as unknown as AssetFiles["artworkIndex"],
  title: "/assets/title-87654321.png",
  sounds: "/assets/sounds-12121212.wav",
  soundIndex: {
    rate: 48_000,
    // One sample for each sound of the game.
    clips: Object.fromEntries(
      SOUND_NAMES.map((name, start) => [name, { start, length: 1 }]),
    ),
  },
  music: "/assets/music-34343434.mp3",
};

const ATLAS: Picture = {
  width: 38,
  height: 5,
  data: new Uint8ClampedArray(38 * 5 * 4).fill(255),
};

/** Answers with the sounds, or with anything for the picture. */
async function serve(url: string): Promise<Response> {
  return new Response(
    url === FILES.sounds
      ? new Uint8Array(wavOf(SOUND_NAMES.map(() => 0.5)))
      : new Uint8Array([1, 2, 3]),
  );
}

describe("loadAssets", () => {
  it("loads and decodes artwork and returns the title address", async () => {
    const requested: string[] = [];
    const assets = await loadAssets(
      FILES,
      async (url) => {
        requested.push(url);
        return serve(url);
      },
      async () => ATLAS,
    );
    // The music is loaded while it plays.
    expect(requested.sort()).toEqual([FILES.artwork, FILES.sounds]);
    expect(assets.music).toBe(FILES.music);
    expect(assets.sounds.clip("steps")).toHaveLength(1);
    expect(assets.title).toBe(FILES.title);
    expect(assets.artwork.clip("street/items", "one", "coin").width).toBe(12);
  });

  it("wraps fetch rejection in an AssetError naming the address", async () => {
    await expect(
      loadAssets(
        FILES,
        async (url) => {
          if (url === FILES.sounds) {
            return serve(url);
          }
          throw new Error("offline");
        },
        async () => ATLAS,
      ),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof AssetError &&
        error.name === "AssetError" &&
        error.message.includes(FILES.artwork),
    );
  });

  it("wraps a non-ok HTTP response in an AssetError naming the address", async () => {
    await expect(
      loadAssets(
        FILES,
        async (url) =>
          url === FILES.sounds
            ? serve(url)
            : new Response(null, { status: 404 }),
        async () => ATLAS,
      ),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof AssetError && error.message.includes(FILES.artwork),
    );
  });

  it("wraps decode failure in an AssetError naming the address", async () => {
    await expect(
      loadAssets(FILES, serve, async () => {
        throw new Error("corrupt");
      }),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof AssetError && error.message.includes(FILES.artwork),
    );
  });

  it.each([
    ["cannot be loaded", async () => new Response(null, { status: 404 })],
    ["is damaged", async () => new Response(new Uint8Array([1, 2, 3]))],
  ])("names the file with the sounds if it %s", async (_, answer) => {
    await expect(
      loadAssets(
        FILES,
        (url) => (url === FILES.sounds ? answer() : serve(url)),
        async () => ATLAS,
      ),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof AssetError && error.message.includes(FILES.sounds),
    );
  });
});
