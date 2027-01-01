import {
  type Artwork,
  type ArtworkIndex,
  createArtwork,
  type Picture,
} from "./artwork";
import { AssetError } from "./asset-error";
import { SHEETS } from "./sheets";
import { readSounds, type SoundIndex, type Sounds } from "./sounds";

export { AssetError };

/** What the module virtual:assets gives the game. */
export interface AssetFiles {
  /** Address of artwork.png. */
  readonly artwork: string;
  readonly artworkIndex: Omit<ArtworkIndex, "title">;
  /** Address of title.png. */
  readonly title: string;
  /** Address of sounds.wav. */
  readonly sounds: string;
  readonly soundIndex: SoundIndex;
  /** Address of music.mp3. */
  readonly music: string;
}

export interface Assets {
  readonly artwork: Artwork;
  /** Address of the title picture. */
  readonly title: string;
  readonly sounds: Sounds;
  /** Address of the music, which is loaded while it plays. */
  readonly music: string;
}

type Fetch = (url: string) => Promise<Response>;

/** Every failure, of fetch, of the answer of the server, of decode or of readSounds, becomes an AssetError. */
export async function loadAssets(
  files: AssetFiles,
  fetch: Fetch,
  decode: (file: Blob) => Promise<Picture>,
): Promise<Assets> {
  const load = async <T>(
    url: string,
    read: (response: Response) => Promise<T>,
  ): Promise<T> => {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`the server answers ${response.status}`);
      }
      return await read(response);
    } catch (error) {
      const text = error instanceof AssetError ? error.message : String(error);
      throw new AssetError(`${url} cannot be read: ${text}`);
    }
  };
  const [picture, sounds] = await Promise.all([
    load(files.artwork, async (response) => decode(await response.blob())),
    load(files.sounds, async (response) =>
      readSounds(await response.arrayBuffer(), files.soundIndex),
    ),
  ]);
  return {
    artwork: createArtwork(picture, files.artworkIndex, SHEETS),
    title: files.title,
    sounds,
    music: files.music,
  };
}
