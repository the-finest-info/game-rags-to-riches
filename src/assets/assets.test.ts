import { describe, expect, it } from "vitest";
import type { Picture } from "./artwork";
import { AssetError, type AssetFiles, loadAssets } from "./assets";

const FILES: AssetFiles = {
  artwork: "/assets/artwork-12345678.png",
  artworkIndex: {
    "colours/night": {
      x: 0,
      y: 0,
      cell: { width: 1, height: 1 },
      columns: 2,
      rows: 2,
    },
    "street/items": {
      x: 2,
      y: 0,
      cell: { width: 12, height: 5 },
      columns: 3,
      rows: 1,
    },
  },
  title: "/assets/title-87654321.png",
};

const ATLAS: Picture = {
  width: 38,
  height: 5,
  data: new Uint8ClampedArray(38 * 5 * 4).fill(255),
};

describe("loadAssets", () => {
  it("loads and decodes artwork and returns the title address", async () => {
    const requested: string[] = [];
    const assets = await loadAssets(
      FILES,
      async (url) => {
        requested.push(url);
        return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
      },
      async () => ATLAS,
    );
    expect(requested).toEqual([FILES.artwork]);
    expect(assets.title).toBe(FILES.title);
    expect(assets.artwork.clip("street/items", "one", "coin").width).toBe(12);
  });

  it("wraps fetch rejection in an AssetError naming the address", async () => {
    await expect(
      loadAssets(
        FILES,
        async () => {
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
        async () => new Response(null, { status: 404 }),
        async () => ATLAS,
      ),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof AssetError && error.message.includes(FILES.artwork),
    );
  });

  it("wraps decode failure in an AssetError naming the address", async () => {
    await expect(
      loadAssets(
        FILES,
        async () => new Response(new Uint8Array([1]), { status: 200 }),
        async () => {
          throw new Error("corrupt");
        },
      ),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof AssetError && error.message.includes(FILES.artwork),
    );
  });
});
