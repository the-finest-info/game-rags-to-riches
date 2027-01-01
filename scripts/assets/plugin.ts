import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";
import type { Plugin } from "vite";
import { prepareArtwork } from "./artwork.ts";
import { prepareSounds } from "./sounds.ts";

const NAME = "virtual:assets";
/** The zero keeps other plugins away from it. */
const ID = `\0${NAME}`;
/** Below the root of the project; not committed. */
const PREPARED = "build/assets";

/**
 * Provides virtual:assets from the pictures and the sounds. Each problem is a line "<name of the folder>/<file>: <text>", e.g.
 * "art/street/items.png: is missing": a build fails with an error that has all these lines. The
 * development server fails to transform virtual:assets with the same error; after a change in the folder it sends
 * { type: "full-reload" } with server.ws.send, or, if there are problems, { type: "error", err } with the lines in
 * err.message.
 */
export function assetsPlugin(folders: {
  readonly art: string;
  readonly sound: string;
}): Plugin {
  let root = "";
  const inRoot = (path: string) => resolve(root, path);

  /** Writes the prepared files and returns the code of the module; throws an Error with all problems. */
  const prepare = (): string => {
    const prepared = [
      { folder: folders.art, ...prepareArtwork(inRoot(folders.art)) },
      { folder: folders.sound, ...prepareSounds(inRoot(folders.sound)) },
    ];
    const lines = prepared.flatMap(({ folder, problems }) =>
      problems.map(
        ({ file, text }) => `${basename(inRoot(folder))}/${file}: ${text}`,
      ),
    );
    if (lines.length > 0) {
      throw new Error(lines.join("\n"));
    }
    const files = new Map(prepared.flatMap(({ files }) => [...files]));
    mkdirSync(inRoot(PREPARED), { recursive: true });
    for (const [name, content] of files) {
      writeFileSync(join(inRoot(PREPARED), name), content);
    }
    // Vite gives the files their addresses, with a hash in the built game.
    const path = (name: string) =>
      JSON.stringify(
        `${join(inRoot(PREPARED), name).replaceAll(sep, "/")}?url&no-inline`,
      );
    const json = (name: string) => new TextDecoder().decode(files.get(name));
    return [
      `import artwork from ${path("artwork.png")};`,
      `import title from ${path("title.png")};`,
      `import sounds from ${path("sounds.wav")};`,
      `import music from ${path("music.mp3")};`,
      `const artworkIndex = ${json("artwork.json")};`,
      `const soundIndex = ${json("sounds.json")};`,
      "export default { artwork, artworkIndex, title, sounds, soundIndex, music };",
    ].join("\n");
  };

  return {
    name: "rags-to-riches-assets",
    // Otherwise Vite reloads the page once more for each prepared file.
    config: () => ({ server: { watch: { ignored: [`**/${PREPARED}/**`] } } }),
    configResolved(config) {
      root = config.root;
    },
    resolveId: (id) => (id === NAME ? ID : undefined),
    load: (id) => (id === ID ? prepare() : undefined),
    configureServer(server) {
      const watched = [inRoot(folders.art), inRoot(folders.sound)];
      server.watcher.add(watched);
      server.watcher.on("all", (_, path) => {
        const isInside = watched.some((folder) =>
          // Outside of the folder the path begins with "..", or a part of it is hidden.
          relative(folder, resolve(path))
            .split(sep)
            .every((part) => !part.startsWith(".")),
        );
        if (!isInside) {
          return;
        }
        const module = server.moduleGraph.getModuleById(ID);
        if (module) {
          server.moduleGraph.invalidateModule(module);
        }
        try {
          prepare();
          server.ws.send({ type: "full-reload" });
        } catch (error) {
          const { message } = error as Error;
          server.ws.send({ type: "error", err: { message, stack: "" } });
        }
      });
    },
  };
}
