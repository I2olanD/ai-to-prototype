# AGENTS.md

Guidance for coding agents working in this repository. `CLAUDE.md` is a symlink to this file.

## Repository shape

Three deliverables, one repo, **one shared version number**:

| Deliverable | Path | Published as |
|---|---|---|
| Claude Code / OpenCode plugin (3 skills) | `plugin/`, `.claude-plugin/marketplace.json` | plugin marketplace |
| Browser variant-picker runtime | `packages/prototype/` | not published; built into `plugin/skills/prototype/scripts/prototype.min.js` |
| Design-token extractor CLI | `packages/design-token-extractor/` | not published; built into `plugin/skills/extract-tokens/scripts/design-token-extractor.js` |

There is **no root `package.json` and no workspace tooling**. Each package installs and builds on its own (`cd packages/<pkg> && bun install`). Bun is the package manager and script runner (`mise.toml`); Node is still installed there because the bundled CLI runs on it (`prototype` requires Node >= 22, the CLI >= 18).

## Commands

```bash
# prototype runtime (packages/prototype)
bun install
bun run test                  # vitest, jsdom, tests colocated as src/*.test.ts
bunx vitest run src/toolbar.test.ts          # single file
bunx vitest run src/toolbar.test.ts -t "..." # single test
bun run lint                  # biome check --error-on-warnings src
bun run typecheck
bun run build                 # vite lib build → plugin/skills/prototype/scripts/prototype.min.js (IIFE)
bun run demo                  # build + open demo/index.html (loads the bundle in plugin/skills/prototype/scripts)

# extractor CLI (packages/design-token-extractor)
bun install
bunx playwright install chromium   # one-time; integration tests need it
bun run test                  # vitest, tests/unit/** + tests/integration/**
bunx vitest run tests/unit/dedup.test.ts
bun run lint                  # eslint src/
bun run typecheck
bun run build                 # tsup → plugin/skills/extract-tokens/scripts/design-token-extractor.js (ESM, Playwright external) + scripts/package.json pinning Playwright
node ../../plugin/skills/extract-tokens/scripts/design-token-extractor.js extract https://example.com --out /tmp/tokens.json
```

CI (`.github/workflows/release.yml`) gates only on `bun run test` for both packages — lint and typecheck are local-only, so run them yourself before pushing.

On pull requests, `.github/workflows/bundles.yml` rebuilds both bundles and fails if they differ from the committed files in `plugin/skills/*/scripts`. The build is deterministic with `--frozen-lockfile`, so a failure means a source change was committed without its rebuilt bundle.

## Release: fully automatic on push to `main`

Every non-`[skip ci]` push to `main` runs the release job, which:

1. Derives the next version from conventional-commit subjects since the last tag (`feat:` → minor, `BREAKING CHANGE`/`type!:` → major, else patch).
2. Runs both test suites **before** any bump.
3. Writes that one version into `.claude-plugin/marketplace.json`, `plugin/.claude-plugin/plugin.json`, and both `package.json`s.
4. Rebuilds both bundles into the skills: `plugin/skills/prototype/scripts/prototype.min.js` and `plugin/skills/extract-tokens/scripts/{design-token-extractor.js,package.json}`. Neither package is published to npm.
5. Commits `chore: release vX.Y.Z [skip ci]` (versions plus the rebuilt bundles), rebases onto `main`, tags, pushes, and cuts a GitHub release.

Consequences: never hand-edit versions (CI owns them). Commit the rebuilt bundles whenever you change a package, because the plugin is installed from the repo and the skills ship the committed files. Commit subjects decide the bump, and both packages always carry the same version even if only one changed. The job is re-runnable: the version comes from the last *pushed* tag.

## The two contracts that couple plugin ↔ runtime

**1. `data-aitp-*` DOM contract.** The `prototype` skill emits markup; the runtime discovers it. Both sides are documented in `plugin/skills/prototype/references/dom-contract-v1.md`. Changing an attribute name means editing that reference, `SKILL.md`, and `packages/prototype/src/{discovery,types}.ts` together.

**2. Bundled script.** The runtime is not hosted anywhere. The skill ships `scripts/prototype.min.js` and tells the agent to copy it into the target project's static directory as `aitp-prototype.min.js` and load it from the page's own origin; finalizing deletes the copy. The copy step is documented in `SKILL.md` and `references/dom-contract-v1.md`, which must stay in step.

## `packages/prototype` — runtime internals

`prototype.ts` is the IIFE entry. It keeps a registry of mounted containers, and for each group it wires `discovery` (parse `[data-aitp-variants]` containers into `VariantGroup`s) → `persistence` (initial variant: `?aitp=<n>`, then the label remembered in `sessionStorage`) → `switcher` (visibility + crossfade/slide, honours `prefers-reduced-motion`) → `toolbar`. The toolbar injects a **closed** shadow root with inlined CSS, so host page styles cannot leak in and nothing is queryable from outside; hosts sit in one fixed dock per position so several groups stack. `accessibility` (arrow keys, digits 1–9, `aria-live` announcements) is not called from the entry; `toolbar.ts` imports it and binds it.

It initialises on `DOMContentLoaded` *and* keeps a `MutationObserver` on `document.body`, because framework-hydrated variants (Next.js, Vue, Svelte) appear after first paint. The observer mounts containers found anywhere in added subtrees, re-mounts a live container whose variant children were swapped (HMR), and destroys toolbars of disconnected containers. Groups with fewer than 2 variants are skipped. `group.id` falls back to the container's DOM position, not a counter, because it is the persistence key.

**Jigs** (`jigs.ts` logic, `jig-panel.ts` UI) expose the custom properties named in a variant's `data-aitp-jigs` as live controls. They write inline custom properties on the variant element, so the skill must declare those properties on the variant root, not on a descendant. The panel is a sibling of `[role=toolbar]`, not a child: otherwise digit keys typed into its inputs would switch variants. jsdom has no `getAnimations`, so replay and speed code paths are guarded and only verifiable in a real browser.

`source-panel.ts` is currently unreferenced — `toolbar.ts` renders no `.source-btn`, so `createSourcePanel` never runs.

## `packages/design-token-extractor` — pipeline internals

`cli.ts` is a thin commander shell (flag coercion → zod validation → run → confidence filter → format → `writeAtomic`). `extract.ts` is the orchestrator:

```
sources/{url,file} → render/playwright (per theme) → categorize/* (per theme slice)
  → dedup → apply-score → name → buildTokenSet
```

Points that are easy to get wrong:

- **Theme handling.** `--theme auto` renders light *and* dark, then drops the dark pass if the two record sets are structurally identical (avoids phantom dark tokens). Records are categorized *per theme slice*, because categorizers group by canonical value and would otherwise collapse a value that exists in both themes into one light-tagged token.
- **Determinism is a requirement.** Token names are `${prefix}-${i+1}` ordered by usage count DESC with a lexicographic tie-break on the stringified value (`name.ts`); `dedup.ts` keys on `type::value::theme` with sorted-key JSON for object values. Same input must always produce the same file.
- **Deliberate v1 drift.** `resolve/css-vars.ts` and `categorize/breakpoint.ts` are implemented, tested, and **not wired in** — the renderer returns computed styles, so `var()` is already resolved and raw `@media` text is unavailable. `TokenSet.breakpoint` is always `{}`. The reasoning is in the `extract.ts` header comment; don't "fix" this by wiring them up without extending the renderer first.
- **`render/extract-in-page.ts` is intentionally duplicated.** Playwright ships `fn.toString()` into the page, so `extractInPageFromGlobals` must be fully self-contained; its property list is a copy of the exported `PROPERTIES`. Change one, change both.
- **Exit codes are part of the API.** `UserError` → 1, `ExtractionError` → 2, `InternalError` → 3 (`errors.ts`). They are documented in the root README, `packages/design-token-extractor/README.md`, and `plugin/skills/extract-tokens/SKILL.md`.
- **Security posture is deliberate — don't relax it.** http/https scheme allowlist, private/loopback/link-local hosts blocked unless `--allow-private-hosts`, URL userinfo stripped from metadata and error messages, `--file` metadata records the basename only (no filesystem layout disclosure), output written via temp-file + `rename`.

## Skills

`plugin/skills/{prototype,extract-tokens,application-design}/SKILL.md`. `prototype` and `application-design` also have a `references/` folder, and `prototype` and `extract-tokens` have a `scripts/` folder; both must be copied with the skill for OpenCode installs. Playwright is not shipped: the `extract-tokens` skill installs it into its own `scripts/node_modules` on first use. `prototype` and `extract-tokens` are user-invocable slash commands. `application-design-concept` is auto-invoked by description match; its folder is `application-design/` but its frontmatter `name` is `application-design-concept`, so grep for both.

The skills are the product surface: behaviour changes there (flags, defaults, output paths, exit-code tables) must land in the matching README sections too.

## Specs

Design docs live in `.start/specs/NNN-slug/` (`requirements.md`, `solution.md`, `plan/phase-*.md`, plus a `README.md` status/decision log). Source comments reference them directly (e.g. "ADR-4", "spec 001, T6.2") — read the spec before changing scoring, naming, or dedup semantics. `docs/` is gitignored.
