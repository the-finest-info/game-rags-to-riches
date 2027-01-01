import type { Artwork, ArtworkIndex, Picture } from "./artwork";

/** What the module virtual:assets gives the game. */
export interface AssetFiles {
  /** Address of artwork.png. */
  readonly artwork: string;
  readonly artworkIndex: Omit<ArtworkIndex, "title">;
  /** Address of title.png. */
  readonly title: string;
}

export interface Assets {
  readonly artwork: Artwork;
  /** Address of the title picture. */
  readonly title: string;
}

/** A prepared file cannot be loaded; the message names its address. */
export class AssetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssetError";
  }
}

type Fetch = (url: string) => Promise<Response>;

/** Every failure, of fetch, of the answer of the server or of decode, becomes an AssetError. */
export async function loadAssets(
  files: AssetFiles,
  fetch: Fetch,
  decode: (file: Blob) => Promise<Picture>,
): Promise<Assets> {
  throw new Error("not written yet");
}
