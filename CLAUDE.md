# Hexoscape (heroscape-map-editor)

HeroScape map editor: Vite, React 18, TypeScript, Zustand + Immer (Zundo
undo/redo), R3F/Three, Tauri 2. Biome: single quotes, no semicolons, 80 cols.
Architecture, coordinate space and data model are described in
[.github/agents/hexoscape.agent.md](.github/agents/hexoscape.agent.md); check
the source before relying on it.

- New terrain: [docs/adding-a-piece.md](docs/adding-a-piece.md).
- UI: Tailwind v4 and shadcn-style components on Base UI, in
  `src/components/ui` (import as `@/components/ui/...`). Read
  [docs/ui-components.md](docs/ui-components.md) before UI work. MUI was
  removed in December 2026; `mui-imports-ratchet.test.ts` fails if it comes
  back. Colors, radius and fonts are tokens in `src/styles/globals.css`.
- Credits: every font, model, texture or map from someone else goes in
  [ASSETS.md](ASSETS.md), with its license file, in the same change.

## Checks

These match CI (`.github/workflows/ci.yml`). The `pre-push` hook in
`.githooks/` runs the lint and format checks; don't skip it, and don't pipe a
check through `tail` or `grep` in a way that hides its exit code.

- `npx @biomejs/biome lint ./src ./e2e playwright.config.ts`
- `npx @biomejs/biome format ./src ./e2e playwright.config.ts` (add `--write`
  to fix). Don't use `biome check --write`: it also reorders imports in many
  files.
- `npx tsc -b` and `npx tsc -p e2e`
- `npm test` (Vitest) and `npm run build`

The browser tests in `e2e/` are a handful on purpose: the app opens, a piece can
be placed on a phone, and saving, loading, sharing and exporting work. **Don't
add browser tests unless the owner asks.** Run `npm run test:e2e:smoke` when a
change touches the UI or the map. After pushing, report and stop; don't wait
for CI.

## Project decisions

### Goals

The full list is `TODO.md` (one bullet per item).

### Workflow

- Work happens on `dev`. Branch from `dev` and open a PR into `dev`.
  Local CLI agents never push to `dev` and never merge.
- After reporting on a PR and getting the owner's go-ahead, the PM (Claude, in
  the cloud) merges it into `dev` (merge commit, no squash). The owner tests
  `dev` by hand.
- `main` is the owner's. It only changes through a release PR from `dev`, and
  a merge into `main` publishes a release. Never push or merge to `main`, and
  never force-push.
- Don't touch `release.yml`, `release-notes.md` or lockfiles unless the task
  is about them. `src-tauri/Cargo.lock` is often dirtied by Rust tooling;
  don't commit it unless asked.
- Don't send personal data (including the owner's email) to any external
  service.

#### Documentation

- When a PR adds, moves, or deletes a feature entry point, Context Provider,
  Zustand store, or `#[tauri::command]`, update the corresponding section in
  `ATLAS.md` before opening the PR.

### Decisions

- Unknown pieces on load: drop and warn. They never enter the app and never
  cause crashes (`buildupJsonFileMap` returns `droppedPieces`; the load sites
  show one warning).
- Double-stacking fluid tiles is considered stable (December 2026). Tests may
  pin its behavior. If you find an inconsistency, report it rather than
  changing the behavior on your own.
- Canonical state is `boardPieces`; `boardHexes` is the derived grid
  expansion. Laur wall add-ons (terrain `laurWallAddon`) render straight from
  `boardPieces`. Their footprints (`src/data/laurAddonFootprints.ts`) feed the
  conflict checks and the edges-and-nodes cells in `src/data/hexGrid/`.

### Tests and the `it.fails` convention

Read [src/__tests__/README.md](src/__tests__/README.md) first, and register
new tests there. Tests are pure-logic characterization tests. A known defect is
written as an `it.fails` test titled `KNOWN GAP: ...`: it passes while the
defect exists and goes red when someone fixes it. Fixing one means changing it
to `it`. Never flip one (or weaken a test) just to get green; a gap that goes
red unexpectedly means the defect is not what was described, so report it.

### Browser automation (Playwright)

The 3D map is a canvas that Playwright cannot see into. Read
[e2e/README.md](e2e/README.md) before driving the app in a browser. In short:
open `/hs?e2e=1` (not `/`), wait for `window.__APP_READY__` instead of
sleeping, read state from `window.__TEST__.snapshot()` and
`[data-testid="app-status"]`, and click pieces at
`window.__TEST__.screenPosOfPiece(uid)`, never at guessed coordinates.
Controls are found by role and accessible name, so keep those stable when
changing UI.
