// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  type Line,
  playableReleases,
  type Release,
  type Site,
  startPage,
} from "./start-page";

function release(overrides: Partial<Release> = {}): Release {
  const tagName = overrides.tagName ?? "v1.0.0";
  const version = tagName.startsWith("v") ? tagName.slice(1) : tagName;
  return {
    tagName,
    isDraft: false,
    isPrerelease: false,
    publishedAt: "2026-04-01T12:00:00Z",
    assets: [`rags-to-riches-${version}.zip`, "checksums.txt"],
    ...overrides,
  };
}

const mainLine: Line = {
  folder: "latest",
  branch: "main",
  commit: "abc1234",
  date: "2026-04-10",
};

const oldLine: Line = {
  folder: "latest-1.0",
  branch: "v1.0.x",
  commit: "fed9876",
  date: "2026-04-03",
};

const defaultSite: Site = {
  repository: "thst71/game-rags-to-riches",
  lines: [mainLine],
};

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, "text/html");
}

describe("playableReleases", () => {
  it("sorts playable releases by publishedAt, newest first, without mutating the input", () => {
    const oldest = release({
      tagName: "v1.0.0-rc1",
      isPrerelease: true,
      publishedAt: "2026-03-01T10:00:00Z",
    });
    const newest = release({
      tagName: "v1.0.1",
      publishedAt: "2026-04-05T08:30:00Z",
    });
    const middle = release({
      tagName: "v2.0.0-rc.1",
      isPrerelease: true,
      publishedAt: "2026-04-01T23:59:59Z",
    });
    const input = [oldest, newest, middle];

    const result = playableReleases(input);

    expect(result.map((entry) => entry.tagName)).toEqual([
      "v1.0.1",
      "v2.0.0-rc.1",
      "v1.0.0-rc1",
    ]);
    expect(input.map((entry) => entry.tagName)).toEqual([
      "v1.0.0-rc1",
      "v1.0.1",
      "v2.0.0-rc.1",
    ]);
  });

  it("leaves out drafts", () => {
    const draft = release({ tagName: "v1.1.0", isDraft: true });
    const published = release({ tagName: "v1.0.0" });

    expect(
      playableReleases([draft, published]).map((entry) => entry.tagName),
    ).toEqual(["v1.0.0"]);
  });

  it("leaves out tags that do not match the supported version format", () => {
    const valid = [
      release({
        tagName: "v10.20.30-alpha.1-2",
        publishedAt: "2026-04-03T00:00:00Z",
      }),
      release({ tagName: "v1.2.3-rc1", publishedAt: "2026-04-02T00:00:00Z" }),
      release({ tagName: "v0.1.0", publishedAt: "2026-04-01T00:00:00Z" }),
    ];
    const invalid = [
      release({ tagName: "1.0.0" }),
      release({ tagName: "v1.0" }),
      release({ tagName: "v1.0.0+build1" }),
      release({ tagName: "v1.0.0/extra" }),
      release({ tagName: "v1.0.0<script>" }),
      release({ tagName: "v1.0.0_rc1" }),
      release({ tagName: "latest" }),
    ];

    expect(
      playableReleases([...invalid, ...valid]).map((entry) => entry.tagName),
    ).toEqual(["v10.20.30-alpha.1-2", "v1.2.3-rc1", "v0.1.0"]);
  });

  it("leaves out releases without the matching zip file for players", () => {
    const noAssets = release({ tagName: "v1.0.0", assets: [] });
    const docsOnly = release({
      tagName: "v1.0.1",
      assets: ["checksums.txt", "release-notes.html"],
    });
    const wrongZip = release({
      tagName: "v1.0.2",
      assets: ["rags-to-riches-v1.0.2.zip", "rags-to-riches-1.0.1.zip"],
    });
    const playable = release({
      tagName: "v1.0.3",
      assets: [
        "checksums.txt",
        "rags-to-riches-1.0.3.zip",
        "release-notes.html",
      ],
    });

    expect(
      playableReleases([noAssets, docsOnly, wrongZip, playable]).map(
        (entry) => entry.tagName,
      ),
    ).toEqual(["v1.0.3"]);
  });
});

describe("startPage", () => {
  it("renders an English HTML document with title image, one h1, inline style and no script", () => {
    const doc = parse(startPage([release()], defaultSite));

    expect(doc.documentElement.getAttribute("lang")).toBe("en");
    expect(doc.querySelector("title")?.textContent?.trim()).toBeTruthy();
    expect(doc.querySelectorAll("h1")).toHaveLength(1);
    expect(doc.querySelector("h1")?.textContent?.trim()).toBeTruthy();
    expect(doc.querySelector("style")?.textContent?.trim()).toBeTruthy();
    expect(doc.querySelectorAll("script")).toHaveLength(0);

    const image = doc.querySelector('img[src="title.png"]');
    expect(image).not.toBeNull();
    expect(image?.getAttribute("alt")).toBe("Rags to Riches");
  });

  it("lists latest first and playable releases newest first with metadata and links", () => {
    const older = release({
      tagName: "v1.0.0-rc1",
      isPrerelease: true,
      publishedAt: "2026-03-15T18:45:00Z",
    });
    const newer = release({
      tagName: "v1.0.0",
      isPrerelease: false,
      publishedAt: "2026-04-02T09:15:00Z",
    });
    const draft = release({
      tagName: "v2.0.0",
      isDraft: true,
      publishedAt: "2026-04-09T00:00:00Z",
    });
    const noZip = release({
      tagName: "v1.0.1",
      assets: ["checksums.txt"],
      publishedAt: "2026-04-08T00:00:00Z",
    });
    const badTag = release({
      tagName: "v1.0.2+build",
      publishedAt: "2026-04-07T00:00:00Z",
    });

    const doc = parse(
      startPage([older, draft, newer, noZip, badTag], defaultSite),
    );
    const links = [...doc.querySelectorAll("a")];
    const body = doc.body.textContent ?? "";

    expect(
      links
        .filter((link) => link.textContent?.trim() === "Play")
        .map((link) => link.getAttribute("href")),
    ).toEqual(["latest/", "v1.0.0/", "v1.0.0-rc1/"]);

    expect(
      links
        .filter((link) => link.textContent?.trim() === "Release notes")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      "https://github.com/thst71/game-rags-to-riches/releases/tag/v1.0.0",
      "https://github.com/thst71/game-rags-to-riches/releases/tag/v1.0.0-rc1",
    ]);

    expect(
      links
        .filter((link) => link.textContent?.trim() === "Download")
        .map((link) => link.getAttribute("href")),
    ).toEqual([
      "https://github.com/thst71/game-rags-to-riches/releases/download/v1.0.0/rags-to-riches-1.0.0.zip",
      "https://github.com/thst71/game-rags-to-riches/releases/download/v1.0.0-rc1/rags-to-riches-1.0.0-rc1.zip",
    ]);

    expect(body).toMatch(/\blatest\b/i);
    expect(body).toMatch(/\bunfinished\b/i);
    expect(body).toContain(mainLine.commit);
    expect(body).toContain(mainLine.date);
    expect(body).toContain("v1.0.0");
    expect(body).toContain("2026-04-02");
    expect(body).toContain("v1.0.0-rc1");
    expect(body).toContain("2026-03-15");
    expect(body).not.toContain("v2.0.0");
    expect(body).not.toContain("v1.0.1");
    expect(body).not.toContain("v1.0.2+build");
    expect(body).not.toContain("No release yet.");
  });

  it("lists each line with its own folder, branch, commit and date", () => {
    const site: Site = { ...defaultSite, lines: [mainLine, oldLine] };
    const doc = parse(startPage([release()], site));
    const entries = [...doc.querySelectorAll("li")].map((entry) => ({
      text: entry.textContent ?? "",
      play: entry.querySelector("a")?.getAttribute("href"),
    }));

    expect(entries.map(({ play }) => play)).toEqual([
      "latest/",
      "latest-1.0/",
      "v1.0.0/",
    ]);
    [mainLine, oldLine].forEach(({ branch, commit, date }, index) => {
      for (const part of [branch, commit, date, "unfinished"]) {
        expect(entries[index].text).toContain(part);
      }
    });
  });

  it("marks pre-releases and does not mark full releases as pre-release", () => {
    const fullDoc = parse(
      startPage(
        [release({ tagName: "v1.0.0", isPrerelease: false })],
        defaultSite,
      ),
    );
    expect(fullDoc.body.textContent ?? "").not.toMatch(/\bpre-release\b/i);

    const preDoc = parse(
      startPage(
        [release({ tagName: "v1.0.0-rc1", isPrerelease: true })],
        defaultSite,
      ),
    );
    expect(preDoc.body.textContent ?? "").toMatch(/\bpre-release\b/i);
  });

  it("uses the repository from site for release notes and download links", () => {
    const otherSite: Site = {
      repository: "alice/rags-fork",
      lines: [mainLine],
    };
    const doc = parse(startPage([release({ tagName: "v1.2.3" })], otherSite));
    const links = [...doc.querySelectorAll("a")];

    expect(
      links
        .find((link) => link.textContent?.trim() === "Release notes")
        ?.getAttribute("href"),
    ).toBe("https://github.com/alice/rags-fork/releases/tag/v1.2.3");
    expect(
      links
        .find((link) => link.textContent?.trim() === "Download")
        ?.getAttribute("href"),
    ).toBe(
      "https://github.com/alice/rags-fork/releases/download/v1.2.3/rags-to-riches-1.2.3.zip",
    );
  });

  it("shows 'No release yet.' while keeping latest when there is no playable release", () => {
    const unplayable: readonly Release[] = [
      release({ tagName: "v1.0.0", isDraft: true }),
      release({ tagName: "v1.0.1", assets: [] }),
    ];

    for (const input of [[], unplayable]) {
      const doc = parse(startPage(input, defaultSite));
      const links = [...doc.querySelectorAll("a")];
      const body = doc.body.textContent ?? "";

      expect(body).toContain("No release yet.");
      expect(body).toMatch(/\blatest\b/i);
      expect(body).toMatch(/\bunfinished\b/i);
      expect(body).toContain(mainLine.commit);
      expect(body).toContain(mainLine.date);
      expect(
        links
          .filter((link) => link.textContent?.trim() === "Play")
          .map((link) => link.getAttribute("href")),
      ).toEqual(["latest/"]);
      expect(
        links.filter((link) => link.textContent?.trim() === "Release notes"),
      ).toHaveLength(0);
      expect(
        links.filter((link) => link.textContent?.trim() === "Download"),
      ).toHaveLength(0);
    }
  });
});
