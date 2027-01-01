import { readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { describe, expect, it } from "vitest";

const COLOUR_PATTERN =
  /#[0-9a-f]{3}(?:[0-9a-f]{1}|[0-9a-f]{3}|[0-9a-f]{5})?\b|\b(?:rgba?|hsla?|hwb|ok?(?:lab|lch))\s*\(/gi;

describe("colours in src/", () => {
  it("contains only the single dark colour of the street view outside CSS and tests", () => {
    const entries = readdirSync("src", {
      recursive: true,
      withFileTypes: true,
    });
    const found: { readonly file: string; readonly colour: string }[] = [];

    for (const entry of entries) {
      if (!entry.isFile()) {
        continue;
      }
      const fullPath = join(entry.parentPath, entry.name);
      const rel = fullPath.replace(/^src[\\/]/, "").replaceAll(sep, "/");
      if (
        rel.startsWith("testing/") ||
        rel.endsWith(".test.ts") ||
        rel.endsWith(".css")
      ) {
        continue;
      }
      const content = readFileSync(fullPath, "utf8");
      for (const match of content.matchAll(COLOUR_PATTERN)) {
        found.push({ file: rel, colour: match[0] });
      }
    }

    expect(found).toEqual([
      {
        file: "street-view/street-view.ts",
        colour: expect.stringMatching(/^#[0-9a-f]{6}$/i),
      },
    ]);
  });
});
