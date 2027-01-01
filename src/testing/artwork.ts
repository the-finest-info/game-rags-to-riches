import { readFileSync } from "node:fs";
import { prepareArtwork } from "../../scripts/assets/artwork";
import { readPng } from "../../scripts/assets/png";
import { type Artwork, createArtwork, type Picture } from "../assets/artwork";
import { SHEETS } from "../assets/sheets";

let artwork: Artwork | undefined;

/** The artwork of the game, made from the real files as the build does it. */
export function realArtwork(): Artwork {
  artwork ??= prepareReal();
  return artwork;
}

function prepareReal(): Artwork {
  const { files, problems } = prepareArtwork("art");
  const [picture, index] = ["artwork.png", "artwork.json"].map((name) =>
    files.get(name),
  );
  if (!picture || !index) {
    throw new Error(JSON.stringify(problems));
  }
  return createArtwork(
    readPng(picture),
    JSON.parse(new TextDecoder().decode(index)),
    SHEETS,
  );
}

/** A file of the artists as it is, e.g. "street/items". */
export function artFile(name: string): Picture {
  return readPng(readFileSync(`art/${name}.png`));
}
