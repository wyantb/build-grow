---
name: release-to-gh-pages
description: Publish a new playable version of Build &amp; Grow to GitHub Pages. Use when the user asks to "release", "publish", "deploy", "ship", or "push a new version" of the game, or to bump the game version and put a build on gh-pages.
---

# Release a new version to GitHub Pages

Playable builds of Aether Rising Idle live on the `gh-pages` branch, one directory
per version, served by GitHub Pages at
`https://wyantb.github.io/build-grow/<version>/index.html`. A landing page at
`https://wyantb.github.io/build-grow/` lists every released version and links
to the latest.

A release is a two-step operation: bump the version, then deploy. There is no
back-and-forth and no manual file copying — the deploy script does it all.

## When to bump which number

`GAME_VERSION` (in `src/systems/gameVersion.ts`) is `major.minor.patch`.

- **patch** (0.1.0 → 0.1.1): bug fixes, UI tweaks, balance changes that an old
  save can still load. This is the common case.
- **minor** (0.1.x → 0.2.0): a new feature. An old save loads with a warning.
- **major** (0.x → 1.0.0): a change to the rules that an old save may not make
  sense against. An old save is refused.

The save's `gameVersion` is recorded when it is written, so a player's save
always loads against the build that wrote it — each version keeps its own
directory on `gh-pages`, so old URLs stay playable.

## Steps

1. **Bump the version.** Edit one line in `src/systems/gameVersion.ts`:

   ```ts
   export const GAME_VERSION = '0.1.1';
   ```

   The version must be `major.minor.patch` or the deploy refuses it. Do not
   hardcode the version anywhere else; everything reads `GAME_VERSION`.

2. **Commit and push to `main`.**

   ```sh
   git add src/systems/gameVersion.ts
   git commit -m "Bump GAME_VERSION to 0.1.1"
   git push origin main
   ```

   The deploy builds from the current working tree, so the source for the
   version you are shipping should already be on `main`.

3. **Deploy.**

   ```sh
   npm run deploy
   ```

   That single command:
   - reads `GAME_VERSION` from source,
   - runs the full gate (`npm run check`: lint + typecheck + tests + build) so
     a broken build never ships,
   - builds with `VITE_BASE=/build-grow/<version>/` so assets resolve,
   - replaces only `gh-pages/<version>/` on the `gh-pages` branch, leaving
     every other released version intact,
   - rewrites the root landing page to list every release with the new one as
     "latest",
   - commits and pushes `gh-pages`.

   To deploy a version that differs from `GAME_VERSION` (rare), pass it
   explicitly: `node scripts/deploy.mjs 0.2.0`.

4. **Point the player at the live URL.**

   ```
   https://wyantb.github.io/build-grow/<version>/index.html
   ```

   The landing page is at `https://wyantb.github.io/build-grow/`.

## The deploy never touches `main`

The script builds from the working tree and pushes only to `gh-pages`, via a
temporary worktree in `.gh-pages-worktree` (gitignored). It does not push to
`main`, does not tag, and does not enable Pages (that is a one-time setting in
the GitHub UI: `Settings → Pages → Source: gh-pages`).

## If old versions disappear from gh-pages

Each deploy must preserve every prior version directory. The script fetches
`gh-pages` at full depth and checks out its current tree into the worktree
before replacing only the target version. If a deploy ever drops old releases,
the cause is a worktree that did not materialize prior files (a shallow-clone
symptom) — `git fetch origin +gh-pages:refs/remotes/origin/gh-pages` first, or
run the deploy from a non-shallow clone.

## Verification (optional)

- `git ls-remote origin gh-pages` shows the deploy commit.
- `curl -s https://api.github.com/repos/wyantb/build-grow/contents/?ref=gh-pages | grep name`
  lists the version directories on the branch.
- The live URL can take a minute or two to propagate through the GitHub Pages
  CDN after the push; a 404 immediately after a push usually clears on its
  own.
