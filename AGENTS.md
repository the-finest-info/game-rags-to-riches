# Workspace Guidelines & Rules

rags-to-riches is a remake of the C64 game *Rags to Riches* (1985). This file holds the project's facts and rules; the workflows are skills in `.agents/skills/`.

## How to Work Here

1. **Environment**: Before the first terminal command, apply [environment](.agents/skills/environment/SKILL.md).
2. **Skills**: Before a matching task, read the skill and follow it. Load the referenced skills and profiles only when a step needs them.

| Task | Skill |
|---|---|
| New feature, from idea to backlog | [create-new-feature](.agents/skills/create-new-feature/SKILL.md) |
| Requirement / tech specification / user story | [create-requirement](.agents/skills/create-requirement/SKILL.md), [create-tech-specification](.agents/skills/create-tech-specification/SKILL.md), [create-user-story](.agents/skills/create-user-story/SKILL.md) |
| Change of existing specification items | [update-feature](.agents/skills/update-feature/SKILL.md), [update-requirement](.agents/skills/update-requirement/SKILL.md), [update-user-story](.agents/skills/update-user-story/SKILL.md) |
| Architecture check of new or changed requirements | [update-architecture](.agents/skills/update-architecture/SKILL.md) |
| Architecture decision (ADR) | [create-architecture-decision](.agents/skills/create-architecture-decision/SKILL.md) |
| Implement a story | [implement-user-story](.agents/skills/implement-user-story/SKILL.md) |
| Fix a defect | [fix-bug](.agents/skills/fix-bug/SKILL.md) |
| Done check | [definition-of-done](.agents/skills/definition-of-done/SKILL.md) |
| Commit | [commit](.agents/skills/commit/SKILL.md) |
| Release | [release](.agents/skills/release/SKILL.md) |
| Commands, test tooling | [toolchain](.agents/skills/toolchain/SKILL.md) |
| Specification layout and rules | [spec-system](.agents/skills/spec-system/SKILL.md) |

**Testing: blackbox tests as the final step**, without acceptance scenarios; the blackbox level tests the critical user journeys as the toolchain profile describes.

**Architecture: architecture overview** (`architecture-web.adoc`).

## Precedence

1. This file.
2. The project skills in `.agents/skills/`.
3. Personal instructions and skills of the user (e.g. `~/.claude/skills`, `~/.agents/`). They may only cover the machine environment and how to communicate; they never override a project rule or a project skill of the same purpose.

`.agents/skills/` is the vendored agent-skills library (version in `.agents/skills/VERSION`); adapt it here, under "Project Facts", never by editing it. Update it with `.agents/skills/vendor.sh v<version>`, then commit `chore(agents): vendor agent-skills v<version>`. The spec-validator release is pinned in `.agents/spec-validator.lock`; change it only with `.agents/skills/spec-system/bin/validate-specs --update [v<version>]`.

---

## Project Facts

### Components

| Path | Toolchain profile |
|---|---|
| `.` (TypeScript, Vite) | [node-npm](.agents/skills/toolchain/node-npm/PROFILE.md) |

The contract tasks are npm scripts in `package.json`; there is no `version` task (the version is the release tag) and no `dist` task: `dist/` is the build of Vite, and `scripts/package-release.sh` packs it with the README and the rendered documentation into the zip file of the release (TS-1.5).

### Cooperation of Claude and Gemini

Claude is the main author of the specification, Gemini its reviewer; the user decides.

1. **Draft**: Claude writes one chapter of one level and runs the `check` task.
2. **Review**: Claude calls Gemini from the project root: `agy --mode plan --model gemini-4-neon-medium --output-format json -p "<review request>"`. The first request names the files to read, the files under review and the questions; see "Conversations" below for the next ones. It tells the reviewer to use file reading and search only: a terminal command is denied in this mode and ends the review without a result. The reviewer changes no file; never use `--dangerously-skip-permissions`.
3. **Findings**: numbered, each with severity (must, should, could), item and criterion, problem and proposed wording, then a verdict: approve, approve after changes, or rework. Statements about the original game name their source or are marked "unverified". Gemini answers with findings and verdict only: no summary, no praise, no list of what is correct.
4. **Rework**: Claude checks every finding against the sources and the rules, applies it or rejects it with a reason, runs `check` again and has the result reviewed again. What is still disputed after that goes to the user with both positions.
5. **Commit**: Claude commits the chapter as a draft once Gemini approved it, and reports the items, the rejected findings and the open questions to the user.
6. **Comment**: Gemini has no GitHub account yet. When the pull request is open, Claude posts Gemini's last verdict on it as a comment, headed "Review by Gemini", with the number of findings and what became of them. The comment states what Gemini said and is no approval on GitHub.
7. **Approval**: The user edits the draft or comments on it; Claude reworks it from the diff and has it reviewed again. Start the next level only after the user agreed to it. The final approval is the merge of the pull request by the user; before it, squash the draft and rework commits into two per chapter: one that writes it and one with the review fixes.

In the implementation of a story both write and both review:

- **Contract**: Claude first writes what both need to know and the specification leaves open: the signatures as empty functions, and the missing details in the technical specification.
- **In parallel**: Then both work at the same time without seeing the work of the other. Gemini reads the checkout of the project on the branch `feature/<topic>-tests`; Claude writes the code on `feature/<topic>` in a worktree outside of it, and reads the tests only when the code is finished. Where the two do not fit together, the specification decides who is right; if it is not clear, it is corrected. Claude reports these cases to the user.
- **Tests**: Gemini writes them from the story, the technical specification and the contract. It changes no file: it answers with the whole content of each test file and open questions only, and Claude saves it. Claude reviews them against the specification and lists what it changed in the commit.
- **Code**: Claude writes it; Gemini reviews it like a chapter. Claude never bends a test to the code: a test that seems wrong is settled by the specification.

Conversations with Gemini, to save quota:

- **One conversation per feature**: it goes on across specification, tests, code and every further round. The next feature starts a new one.
- **Continue it** with `--continue`, or with `--conversation <id>` as soon as another conversation came in between, because `--continue` takes the most recent one. The JSON output names the `conversation_id`.
- **Follow-up requests** name only the changed files to read again, and what changed in them.
- **Small questions** about wording, release notes and values of the configuration go to a smaller model in a separate conversation, several at once: `--model gemini-4-hydrogen-medium`. Its answer does not replace the review of a feature.
- **Measure**: Claude takes the tokens of a feature, failed requests included, from `usage` in the JSON output: new input, cached input, output and thinking. The numbers are running totals of a conversation, so the last request of each conversation counts. Only these count; `agy usage` does not show the AI credits. Claude reports the sums to the user. The model stays `gemini-4-neon-medium`: in US-8.3 its findings and tests were as good as those of `gemini-4-neon-high` in US-9.3. A review by `gemini-4-neon-xhigh`, in a conversation of its own, is for large features and only when the user asks for it; Claude never starts one by itself. `agy acp` is not used.

- **The repository is the shared memory**: what is not in the specification or in this file is not agreed. Answers of the user go into `specification/stakeholder/` first, then into the requirements.
- **Open points**: an assumption that no source supports is marked `NOTE: Open: ...` in its item until the user decides.
- **Review requests go to Google**: never include secrets or personal data.

### Material of the Original

This repository is public. Copyrighted material of the original (manual, screenshots, video) never goes into it; it belongs into the private repository `game-rags-to-riches-material`, included as the submodule `material/`. Fetch it with `git submodule update --init`. Build, tests and `check` have to work without it, and the specification names its files as plain text, not as links.

### Definition of Done

No additions to the [definition-of-done](.agents/skills/definition-of-done/SKILL.md) skill yet.

### Branches

Work happens on a branch `feature/<topic>` or `fix/<topic>` and reaches `main` through a pull request.

- `main` is the line of 1.1.
- `v1.0.x` is the line of 1.0, started at the tag `v1.0.0-rc3`. It gets no new features. Work for 1.0 branches from it and returns to it through a pull request.

### Commits of a Story

A story is committed in four steps, so that each can be reviewed on its own. This replaces "one commit per story" of the [implement-user-story](.agents/skills/implement-user-story/SKILL.md) and [commit](.agents/skills/commit/SKILL.md) skills:

1. **Tests** (`test`): the tests of the story, written by Gemini before the code; they fail until the next commit.
2. **Implementation** (`feat`): the code and configuration that make them pass.
3. **Review changes** (`refactor`, or `fix` for a defect): what changed after Gemini's review, in code and tests; left out when nothing changed.
4. **Documentation** (`docs`): release notes and changes to the specification.

The `check` task has to pass from the second commit on. Every commit names the story in `Refs:`. The pull request is merged without squashing.

### Releases

Releases follow the [release](.agents/skills/release/SKILL.md) skill: a signed tag `v<semver>`, pushed by the user, runs `.github/workflows/release.yml`. After it, and after every merge to `main`, `.github/workflows/pages.yml` publishes all releases and the latest builds of `main` and `v1.0.x` on <https://thst71.github.io/game-rags-to-riches/> (TS-11.2).

### Commit Scopes

`spec`, `agents`, `test`; workflows without scope.

---

## Self-Correction & Debugging Protocol

- **Do Not Guess**: Read stack traces and error messages carefully before editing code.
- **Isolate**: Reproduce defects with a minimal automated test before modifying code.
- **Limit Loops**: If a test or build fails more than 3 times for the same reason, stop and ask the user for guidance.
- **Zero Unapproved Dependencies**: Do not add dependencies unless the technical specification names them or the user requests them.
