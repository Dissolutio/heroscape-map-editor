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

These match CI (`.github/workflows/ci.yml`):

- `npx @biomejs/biome lint ./src ./e2e playwright.config.ts`
- `npx @biomejs/biome format ./src ./e2e playwright.config.ts` (add `--write`
  to fix). Don't use `biome check --write`: it also reorders imports in many
  files.
- `npx tsc -b` and `npx tsc -p e2e`
- `npm test` (Vitest) and `npm run build`

CI runs the e2e suite in 5 shards on every PR into `dev`. Agents on the
owner's machine don't run it locally (it takes about 40 minutes there).
They run any checks they need locally, then push, report and stop. They
never wait for or watch cloud CI on a PR; the PM reviews CI and re-prompts
if more is needed.

## Project decisions

### Goals

- A 2D editor, and an app that is usable on phones.
- Accounts and saved maps in a database (Supabase).
- Collections of maps: for tournaments, or pools of maps that fit given
  terrain constraints (`hexMap.setsUsed`).
- Better lighting and theming in the 3D view.
- A homepage worth landing on.
- Finish the hex grid's edges and nodes (some pieces fit, and compute
  conflicts, better that way). Design and remaining steps:
  [docs/edges-and-nodes-design.md](docs/edges-and-nodes-design.md).
- Make it easy for future developers to add new terrain, with good tests.
- Pieces model real physical product: conflict and support checks should
  eventually match reality exactly.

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
