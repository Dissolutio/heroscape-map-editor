# Releasing

`main` only changes through a pull request with green CI (ruleset "main: pull
requests with green CI only", no bypass). Publishing also waits for the owner's
approval in the `release` environment, which holds the signing and Sentry
secrets.

1. Add the user-facing entry for the release to [`release-notes.md`](../release-notes.md)
   on `dev`; the app bundles that file into its What's New dialog.
2. Open a pull request from `dev` into `main` (title like "Release: Dec-08-2026").
   CI runs `checks` and all e2e shards on it. Merge with a merge commit once
   both `checks` and `e2e` are green.
3. The merge to `main` starts the Release Tauri Application workflow. It
   computes the next patch version from the highest `v*` tag, then the build
   jobs wait for approval. In the run, click **Review deployments**, tick
   `release` and **Approve and deploy**. Builds then tag the exact merged
   commit and publish the GitHub release (and the auto-update). If the commit
   already has a `v*` tag, the build is skipped. Runs are serialized and an
   active build is not cancelled. Netlify deploys the website from `main` on
   its own after the merge.
4. For a manual minor or major release, push the chosen tag (for example,
   `git tag v2.0.0 && git push origin v2.0.0`). The workflow uses that version,
   and it still waits for approval.
5. To preview an automatically computed patch version, dispatch the Release
   Tauri Application workflow with `dry_run` enabled. It prints the computed
   version and does not run the build matrix.

The release workflow itself must be verified by the owner on its first real
run. Confirm that the version output is correct, all three platform builds
succeed, the created tag points to the triggering commit, and the published
release contains the expected signed updater assets and Sentry release version.

## Dev web preview

Each push to `dev` uploads the web build made by CI and deploys it as a draft
to `https://dev--<site>.netlify.app`; Netlify does not build it again. The live
website continues to build and deploy from `main` through Netlify.

The `netlify-dev` GitHub environment supplies `NETLIFY_AUTH_TOKEN` and
`NETLIFY_SITE_ID` to the deploy step. To renew the token, create a replacement
personal access token in Netlify, update `NETLIFY_AUTH_TOKEN` in the
`netlify-dev` environment settings, then revoke the old token.
