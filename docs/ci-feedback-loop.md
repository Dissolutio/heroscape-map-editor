# Faster CI feedback: handoff

Written 2026-12-23. This is the plan for shortening the wait between pushing
a PR and knowing whether it works. The first step shipped with this doc;
the rest is for a follow-up agent. Check the workflows and the config before
relying on numbers here: they were measured on this date.

## Where the time goes

- `checks` (`ci.yml`: lint, format, types, Vitest, build): about 2.5 minutes.
- `e2e` (`e2e.yml`, 5 shards): 16 to 27 minutes per PR run, median about 21,
  over the 40 runs before this change. Each shard spends 30 to 45 seconds on
  setup; the rest is tests under software WebGL (SwiftShader), many taking
  15 to 30 seconds each. Installing dependencies is not the problem.
- Docs-only PRs (`docs/todo-*`) spent about 20 minutes each in E2E.
- About one run in six was cancelled by a newer push.
- Rulesets: `dev` requires only `checks`; `main` requires `checks` and `e2e`.
  So waiting for E2E before merging into `dev` is a habit, not a rule.

## What failed, and why it matters

Failing tests in five recent failed PR runs:

| PR branch | Failing spec | Same feature as the change? |
| --- | --- | --- |
| remove-axis-lines-and-update-opacity | `lighting-materials` | yes |
| smooth-rotation-fix | `piece-wheel-rotation` | yes |
| feat/build-dock | `build-dock` | yes |
| scroll-wheel-piece-rotation | `birds-eye-editing` | **no** |
| add-default-infinite-map-option | `mobile-build-controls` | **no** |

Two of five were regressions in another feature. A small or file-selected
PR suite would have missed them. That is why the full suite must keep
running on every PR (so a failure points at one PR), even when nobody waits
for it.

## Done in this change

- `e2e.yml` has a `changes` job. A PR that only touches Markdown, `docs/`,
  `LICENSE` or `.github/agents/` skips the browser jobs; they report
  "skipped", which branch protection treats as passing. `release-notes.md`
  counts as app code (the What's New dialog imports it). The aggregate `e2e`
  check fails if the `changes` job itself fails. Pushes to `main` and manual
  runs always test.
- A new `e2e-smoke` job runs five tests tagged `@smoke` alongside the shards
  and reports in a few minutes. Locally: `npm run test:e2e:smoke`.
- `trace: 'on-first-retry'` instead of `retain-on-failure`: passing tests no
  longer record a trace. CI retries once, so failures are still traced.
- `CLAUDE.md` lets local agents run the smoke tests and the specs for the
  feature they changed. `e2e/README.md` documents the tag.

## Decisions for the owner

1. **Merge into `dev` on `checks` + `e2e-smoke`**, without waiting for the
   full `e2e`. The full suite still runs on the PR and is still required on
   the release PR into `main`. Accepting this means some cross-feature
   regressions land on `dev` (two of the last five failures were of that
   kind), so a red full run on a merged PR needs a prompt fix.
2. **Make `e2e-smoke` a required check on `dev`** (GitHub ruleset
   `branch-protection`). Do this after it has passed reliably on a few
   PRs. The owner changes rulesets; agents don't.
3. **Agents watching fast CI.** `CLAUDE.md` says agents never wait for or
   watch cloud CI. With `checks` and `e2e-smoke` both under about four
   minutes, letting an agent watch only those two and fix failures in the
   same session would save a round trip. That is a policy change for the
   owner to make.

## Next steps for an agent

In order. Each is its own PR into `dev`.

1. **Balance the shards.** Try `fullyParallel: true` in
   `playwright.config.ts`. With one worker per CI runner it adds no
   parallelism, but `--shard` then splits individual tests instead of whole
   files, so heavy files (`graphics-tier` about 5.5 min, `drag-move` about
   4 min, `performance`, `placement-preview` over 3 min each) no longer pile
   up in one shard. Check first: `flat-catalogue-parity.spec.ts` has a
   `beforeAll`, which would then run once per shard that gets its tests.
   Compare the slowest shard's duration before and after on the PR's own
   run. Only write a duration-based balancer if this falls short.
2. **More shards for the release PR only.** Modelled, 8 shards bring the
   slowest shard to about 10 minutes and 10 shards to about 8 (setup
   excluded). This is a public repo on a free account: about 20 concurrent
   jobs. 10 shards per PR with three agent PRs open would queue, so keep 5
   on PRs into `dev` and use 8 to 10 when the base is `main` (matrix chosen
   from `github.base_ref`).
3. **Always run new or edited specs first.** In the `changes` job, list
   `e2e/*.spec.ts` files the PR adds or changes and run them in their own
   job, so the feature being built reports in minutes. Optionally add the
   specs of a feature folder when it is touched, but do not build a full
   file-to-spec map: it drifts, and shared state and rendering code would
   send most PRs to the full suite anyway.
4. **Move checks out of the browser.** Placement legality, picker filtering,
   inventory counts and undo/redo transitions belong in Vitest
   characterization tests (see `src/__tests__/README.md`). Keep Playwright
   for canvas picking, dragging, rendering and full import/export flows.
   Ongoing; take one spec at a time and delete only browser tests whose
   behaviour the new Vitest test fully pins.
5. **Later, maybe:** a lighter rendering mode for interaction tests that
   do not check visuals. It's a large change with real risk of hiding
   rendering bugs; benchmark it before proposing it, and never apply it
   suite-wide.

## Don't

- Don't drop the full suite from PRs into `dev`, or move it only to
  post-merge: post-merge runs on `dev` batch several PRs, and with the
  workflow's `cancel-in-progress` quick merges cancel each other.
- Don't use workflow-level `paths-ignore` for E2E. A required check whose
  workflow never starts leaves the PR waiting forever; skip at job level.
- Don't raise Playwright `workers` on CI: software-WebGL browsers starve
  each other (see the comment in `playwright.config.ts`).
- Don't touch `release.yml`.
