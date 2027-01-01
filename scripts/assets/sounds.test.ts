import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  SAMPLE_RATE,
  type SoundIndex,
  type SoundInfo,
  SOUNDS,
} from "../../src/assets/sounds";
import {
  silentMp3,
  wavOf,
  writeSoundFolder,
} from "../../src/testing/sound-folder";
import { prepareSounds, SILENCE_SAMPLES } from "./sounds";
import { convert, readWav } from "./wav";

const tempDirs: string[] = [];

function makeDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "sounds-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

function writeFile(dir: string, rel: string, content: Uint8Array | string) {
  const full = join(dir, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function toneWav(value: number, length = 100): Buffer {
  return wavOf(Array.from({ length }, () => value));
}

function parseGuideRows(markdown: string): Map<string, string[]> {
  const rows = new Map<string, string[]>();
  for (const line of markdown.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("|")) {
      continue;
    }
    const cells = trimmed
      .slice(1, trimmed.endsWith("|") ? -1 : undefined)
      .split("|")
      .map((cell) => cell.trim());
    if (cells.length < 2) {
      continue;
    }
    const match = /^`([^`]+\.(?:wav|mp3))`$/.exec(cells[0]);
    if (!match) {
      continue;
    }
    const file = match[1];
    rows.set(file, [...(rows.get(file) ?? []), cells[1]]);
  }
  return rows;
}

describe("prepareSounds", () => {
  it("builds sounds.wav with silence between clips, sounds.json, and unchanged music.mp3", () => {
    const dir = makeDir();
    writeSoundFolder(dir);
    writeFile(dir, "README.md", "# Sound\n");
    writeFile(dir, ".DS_Store", "hidden");

    const { files, problems } = prepareSounds(dir);
    expect(problems).toEqual([]);
    expect([...files.keys()].sort()).toEqual([
      "music.mp3",
      "sounds.json",
      "sounds.wav",
    ]);

    expect(files.get("music.mp3")).toEqual(
      new Uint8Array(readFileSync(join(dir, "music.mp3"))),
    );

    const index = JSON.parse(
      new TextDecoder().decode(files.get("sounds.json")!),
    ) as SoundIndex;
    expect(index.rate).toBe(SAMPLE_RATE);

    const combined = convert(readWav(files.get("sounds.wav")!), false);
    const names = Object.keys(SOUNDS) as (keyof typeof SOUNDS)[];
    let expectedStart = 0;
    for (const [i, name] of names.entries()) {
      const clip = index.clips[name];
      expect(clip, name).toBeDefined();
      expect(clip!.start, name).toBe(expectedStart);
      const source = convert(
        readWav(readFileSync(join(dir, `effects/${name}.wav`))),
        SOUNDS[name].isLoop,
      );
      expect(clip!.length, name).toBe(source.length);
      expect(
        combined.subarray(clip!.start, clip!.start + clip!.length),
        name,
      ).toEqual(source);
      if (i < names.length - 1) {
        const gapStart = clip!.start + clip!.length;
        const gap = combined.subarray(gapStart, gapStart + SILENCE_SAMPLES);
        expect(gap.every((sample) => sample === 0)).toBe(true);
        expectedStart = gapStart + SILENCE_SAMPLES;
      }
    }
  });

  it("reports each problem kind alone and several at once", () => {
    // Missing effect
    const dirMissing = makeDir();
    writeSoundFolder(dirMissing);
    rmSync(join(dirMissing, "effects/steps.wav"));
    expect(prepareSounds(dirMissing)).toEqual({
      files: new Map(),
      problems: [
        { file: "effects/steps.wav", text: expect.stringContaining("missing") },
      ],
    });

    // Missing music
    const dirNoMusic = makeDir();
    writeSoundFolder(dirNoMusic);
    rmSync(join(dirNoMusic, "music.mp3"));
    expect(prepareSounds(dirNoMusic)).toEqual({
      files: new Map(),
      problems: [
        { file: "music.mp3", text: expect.stringContaining("missing") },
      ],
    });

    // Extra file not in the list
    const dirExtra = makeDir();
    writeSoundFolder(dirExtra);
    writeFile(dirExtra, "effects/unknown.wav", toneWav(0.3));
    expect(prepareSounds(dirExtra).problems).toEqual([
      {
        file: "effects/unknown.wav",
        text: expect.stringContaining("not in the list"),
      },
    ]);

    // Wrong format WAV and MP3
    const dirFormat = makeDir();
    writeSoundFolder(dirFormat);
    writeFile(dirFormat, "effects/steps.wav", "not a wav");
    writeFile(dirFormat, "music.mp3", "not an mp3");
    const formatProblems = prepareSounds(dirFormat).problems;
    expect(formatProblems).toHaveLength(2);
    expect(formatProblems).toContainEqual({
      file: "effects/steps.wav",
      text: expect.stringContaining("format"),
    });
    expect(formatProblems).toContainEqual({
      file: "music.mp3",
      text: expect.stringContaining("format"),
    });

    // Empty WAV
    const dirEmpty = makeDir();
    writeSoundFolder(dirEmpty);
    writeFile(dirEmpty, "effects/steps.wav", wavOf([]));
    expect(prepareSounds(dirEmpty).problems).toEqual([
      { file: "effects/steps.wav", text: expect.stringContaining("empty") },
    ]);

    // Silent WAV
    const dirSilent = makeDir();
    writeSoundFolder(dirSilent);
    writeFile(dirSilent, "effects/steps.wav", toneWav(0, 200));
    expect(prepareSounds(dirSilent).problems).toEqual([
      { file: "effects/steps.wav", text: expect.stringContaining("silent") },
    ]);

    // Missing credits
    const dirCredits = makeDir();
    writeSoundFolder(dirCredits);
    const credits = JSON.parse(
      readFileSync(join(dirCredits, "credits.json"), "utf8"),
    ) as Record<string, unknown>;
    delete credits["effects/steps.wav"];
    writeFile(dirCredits, "credits.json", JSON.stringify(credits));
    expect(prepareSounds(dirCredits).problems).toEqual([
      { file: "effects/steps.wav", text: expect.stringContaining("credits") },
    ]);
  });

  it("handles an optional sound that is present, missing, or broken", () => {
    const map: Readonly<Record<string, SoundInfo>> = {
      req: { isLoop: false, group: "character" },
      opt: { isLoop: true, group: "surroundings", isOptional: true },
    };

    const dir = makeDir();
    writeFile(dir, "effects/req.wav", toneWav(0.3));
    writeFile(dir, "music.mp3", silentMp3());
    writeFile(
      dir,
      "credits.json",
      JSON.stringify({
        "effects/req.wav": { author: "A", origin: "project" },
        "effects/opt.wav": { author: "A", origin: "project" },
        "music.mp3": { author: "A", origin: "project" },
      }),
    );

    // Optional missing -> succeeds, omitted from index.
    const withoutOpt = prepareSounds(dir, map);
    expect(withoutOpt.problems).toEqual([]);
    const indexWithout = JSON.parse(
      new TextDecoder().decode(withoutOpt.files.get("sounds.json")!),
    ) as SoundIndex<string>;
    expect(indexWithout.clips.req).toBeDefined();
    expect(indexWithout.clips.opt).toBeUndefined();

    // Optional present and valid -> included in index.
    writeFile(dir, "effects/opt.wav", toneWav(0.4));
    const withOpt = prepareSounds(dir, map);
    expect(withOpt.problems).toEqual([]);
    const indexWith = JSON.parse(
      new TextDecoder().decode(withOpt.files.get("sounds.json")!),
    ) as SoundIndex<string>;
    expect(indexWith.clips.opt).toBeDefined();

    // Optional present but broken -> reported as a problem.
    writeFile(dir, "effects/opt.wav", toneWav(0));
    expect(prepareSounds(dir, map).problems).toEqual([
      { file: "effects/opt.wav", text: expect.stringContaining("silent") },
    ]);
  });

  it("accepts the real sound/ folder and matches every converted clip", () => {
    const { files, problems } = prepareSounds("sound");
    expect(problems).toEqual([]);
    expect(files.get("music.mp3")).toEqual(
      new Uint8Array(readFileSync("sound/music.mp3")),
    );

    const index = JSON.parse(
      new TextDecoder().decode(files.get("sounds.json")!),
    ) as SoundIndex;
    const combined = convert(readWav(files.get("sounds.wav")!), false);
    for (const [name, info] of Object.entries<SoundInfo>(SOUNDS)) {
      const clip = index.clips[name as keyof typeof SOUNDS];
      if (info.isOptional && !existsSync(`sound/effects/${name}.wav`)) {
        expect(clip, name).toBeUndefined();
        continue;
      }
      expect(clip, name).toBeDefined();
      const expected = convert(
        readWav(readFileSync(`sound/effects/${name}.wav`)),
        info.isLoop,
      );
      expect(
        combined.subarray(clip!.start, clip!.start + clip!.length),
        name,
      ).toEqual(expected);
    }
  });

  it("has a complete sound/README.md guide linked from README.md and art/README.md", () => {
    const guide = readFileSync("sound/README.md", "utf8");
    const rows = parseGuideRows(guide);
    const expectedFiles = new Set<string>(["music.mp3"]);

    expect(rows.get("music.mp3"), "music.mp3").toEqual(["in a loop"]);
    for (const [name, info] of Object.entries<SoundInfo>(SOUNDS)) {
      const file = `effects/${name}.wav`;
      expectedFiles.add(file);
      const mode = `${info.isLoop ? "in a loop" : "once"}${info.isOptional ? ", optional" : ""}`;
      expect(rows.get(file), file).toEqual([mode]);
    }
    const extra = [...rows.keys()].filter((file) => !expectedFiles.has(file));
    expect(extra).toEqual([]);

    const readme = readFileSync("README.md", "utf8");
    expect(readme).toMatch(
      /https:\/\/github\.com\/[^\s)>]+\/sound\/README\.md/,
    );

    const artGuide = readFileSync("art/README.md", "utf8");
    expect(artGuide).toContain("sound/README.md");
  });
});
