import {
  type Artwork,
  type ArtworkIndex,
  createArtwork,
  type Picture,
} from "./artwork";
import { SHEETS } from "./sheets";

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
  let picture: Picture;
  try {
    const response = await fetch(files.artwork);
    if (!response.ok) {
      throw new Error(`the server answers ${response.status}`);
    }
    picture = await decode(await response.blob());
  } catch (error) {
    throw new AssetError(`${files.artwork} cannot be read: ${String(error)}`);
  }
  return {
    artwork: createArtwork(picture, files.artworkIndex, SHEETS),
    title: files.title,
  };
}
