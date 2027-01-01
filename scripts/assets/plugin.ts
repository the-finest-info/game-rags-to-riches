import type { Plugin } from "vite";

/**
 * Provides virtual:assets. Each problem is a line "<name of the folder>/<file>: <text>", e.g.
 * "art/street/items.png: is missing": a build fails with an error that has all these lines. The
 * development server fails to transform virtual:assets with the same error; after a change in the folder it sends
 * { type: "full-reload" } with server.ws.send, or, if there are problems, { type: "error", err } with the lines in
 * err.message.
 */
export function assetsPlugin(folders: { readonly art: string }): Plugin {
  throw new Error("not written yet");
}
