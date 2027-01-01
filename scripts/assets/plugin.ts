import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";
import type { Plugin } from "vite";
import { prepareArtwork } from "./artwork.ts";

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
    const { files, problems } = prepareArtwork(inRoot(folders.art));
    if (problems.length > 0) {
      const folder = basename(inRoot(folders.art));
      throw new Error(
        problems
          .map(({ file, text }) => `${folder}/${file}: ${text}`)
          .join("\n"),
      );
    }
    mkdirSync(inRoot(PREPARED), { recursive: true });
    for (const [name, content] of files) {
      writeFileSync(join(inRoot(PREPARED), name), content);
    }
    // Vite gives the files their addresses, with a hash in the built game.
    const path = (name: string) =>
      JSON.stringify(
        `${join(inRoot(PREPARED), name).replaceAll(sep, "/")}?url&no-inline`,
      );
    return [
      `import artwork from ${path("artwork.png")};`,
      `import title from ${path("title.png")};`,
      `const artworkIndex = ${new TextDecoder().decode(files.get("artwork.json"))};`,
      "export default { artwork, artworkIndex, title };",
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
      const folder = inRoot(folders.art);
      server.watcher.add(folder);
      server.watcher.on("all", (_, path) => {
        const below = relative(folder, resolve(path)).split(sep);
        // Outside of the folder, which begins with "..", or hidden.
        if (below.some((part) => part.startsWith("."))) {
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
