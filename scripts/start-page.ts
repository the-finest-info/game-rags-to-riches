import { readFileSync } from "node:fs";

/** A release of GitHub, with the names of its attached files. */
export interface Release {
  readonly tagName: string;
  readonly isDraft: boolean;
  readonly isPrerelease: boolean;
  /** ISO 8601, UTC. */
  readonly publishedAt: string;
  readonly assets: readonly string[];
}

/** The latest build of a branch. */
export interface Line {
  /** Its folder on the page. */
  readonly folder: string;
  readonly branch: string;
  /** Short hash of the build. */
  readonly commit: string;
  /** Date of this commit, YYYY-MM-DD. */
  readonly date: string;
}

export interface Site {
  /** Owner and name. */
  readonly repository: string;
  readonly lines: readonly Line[];
}

const RELEASE_TAG = /^v\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

function zipOf(tagName: string): string {
  return `rags-to-riches-${tagName.slice(1)}.zip`;
}

/** The releases that have a folder on the page, the newest first. */
export function playableReleases(
  releases: readonly Release[],
): readonly Release[] {
  return releases
    .filter(
      ({ isDraft, tagName, assets }) =>
        !isDraft &&
        RELEASE_TAG.test(tagName) &&
        assets.includes(zipOf(tagName)),
    )
    .sort(
      (one, other) =>
        Date.parse(other.publishedAt) - Date.parse(one.publishedAt),
    );
}

const STYLE = `
      body {
        margin: 0 auto;
        max-width: 40rem;
        padding: 1rem;
        background: #17161b;
        color: #f3e3b0;
        font-family: ui-monospace, Menlo, Consolas, monospace;
        line-height: 1.5;
      }
      img {
        width: 100%;
        height: auto;
        image-rendering: pixelated;
      }
      a {
        color: #f5c838;
      }
      li {
        margin-bottom: 1rem;
      }`;

function releaseEntry(
  { tagName, isPrerelease, publishedAt }: Release,
  repository: string,
): string {
  const releases = `https://github.com/${repository}/releases`;
  const kind = isPrerelease ? ", pre-release" : "";
  return `
        <li>
          <strong>${tagName}</strong> (${publishedAt.slice(0, 10)}${kind})<br />
          <a href="${tagName}/">Play</a>
          <a href="${releases}/tag/${tagName}">Release notes</a>
          <a href="${releases}/download/${tagName}/${zipOf(tagName)}">Download</a>
        </li>`;
}

function lineEntry({ folder, branch, commit, date }: Line): string {
  return `
        <li>
          <strong>${folder}</strong> (${date}, branch ${branch}, commit ${commit}), unfinished: may have errors<br />
          <a href="${folder}/">Play</a>
        </li>`;
}

/** The page that lists all versions; tags, lines, repository and dates need no escaping in HTML. */
export function startPage(
  releases: readonly Release[],
  { repository, lines }: Site,
): string {
  const entries = playableReleases(releases).map((release) =>
    releaseEntry(release, repository),
  );
  const list =
    entries.length > 0
      ? `<ul>${entries.join("")}
      </ul>`
      : "<p>No release yet.</p>";
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" href="data:," />
    <title>Rags to Riches – play online</title>
    <style>${STYLE}
    </style>
  </head>
  <body>
    <main>
      <h1>Rags to Riches</h1>
      <img src="title.png" alt="Rags to Riches" width="320" height="208" />
      <p>
        A remake of the C64 game of 1985. Start on the street and own a million dollars in as few days as
        possible. It is played with the keyboard. Every version keeps its own saved game in your browser.
      </p>
      <h2>Latest Builds</h2>
      <ul>${lines.map(lineEntry).join("")}
      </ul>
      <h2>Releases</h2>
      ${list}
      <p><a href="https://github.com/${repository}">Source and instructions</a></p>
    </main>
  </body>
</html>
`;
}

function run([command, file, linesFile, repository]: string[]): string {
  const read = (name: string): unknown =>
    JSON.parse(readFileSync(name, "utf8"));
  const releases = () => read(file) as Release[];
  if (command === "tags" && file) {
    return playableReleases(releases())
      .map(({ tagName }) => `${tagName}\n`)
      .join("");
  }
  if (command === "page" && repository) {
    return startPage(releases(), {
      repository,
      lines: read(linesFile) as Line[],
    });
  }
  throw new Error(
    "usage: start-page.ts tags <releases.json> | page <releases.json> <lines.json> <repository>",
  );
}

if (import.meta.main) {
  process.stdout.write(run(process.argv.slice(2)));
}
