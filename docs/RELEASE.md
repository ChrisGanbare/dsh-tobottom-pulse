# Release and distribution

How this plugin gets installed, how it gets listed in the DSH plugin market, and what has to
happen after an install for a new build to take effect.

## How users install it

The plugin is not published to npm. It installs from this repository, which is plain JavaScript
with no build step and no dependencies.

In the app: **Plugins → Add plugin**, give the repository
`https://github.com/ChrisGanbare/dsh-tobottom-pulse`, then **Enable now**. From a shell:

```sh
dsh plugin --profile <profile> add github:ChrisGanbare/dsh-tobottom-pulse
```

The profile records a `link:`/git dependency; the installed bundle resolves `client.js` and
`cordis.patch.yml` from the checkout, and the package declares `dsh.bundle.patch` so the Loader
inserts its row.

## After installing or updating: restart the app

The Host builds its client-module manifest **at startup**. Changing the bundle's files and then
reloading the window does not rebuild that manifest: every plugin module 404s
(`…/plugins/<package>/client.js?rev=…`), the entries are skipped with `entries did not activate`,
and the plugin simply does not run — with no error that points at the cause.

- **Fresh install or changed bundle → quit and relaunch the app.** A window reload (Ctrl+R) is
  not enough in this build.
- The page's own console is the place to confirm: `document.getElementById('dsh-tobottom-pulse-style')`
  should be non-null after the restart.

## Listing in the plugin market

The market app (`dsh-market`) does not store packages. Its catalogue is the curated
[awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) registry, which is
read at runtime; whatever is listed there appears in the market and in the Discover tab.

One pull request, one file: `data/plugins/<owner>__<repo>.yml`.

```yaml
url: https://github.com/ChrisGanbare/dsh-tobottom-pulse
name: ChrisGanbare/dsh-tobottom-pulse
category: ui
description:
  en: Replaces the chat's scroll-to-bottom button with three waving dots while a session is running, and shows the arrow again on hover.
  zh: 会话运行中把回到底部按钮换成三点跳动，鼠标悬停时恢复箭头。
```

Rules that the repository's CI enforces (a failure here is automatic, no reviewer involved):

| Check | Requirement |
|---|---|
| File name | Must match the slug of `url`: `owner__repo.yml` |
| `url` | `https://github.com/owner/repo` |
| `category` | One of their fixed set; this plugin is `ui` (a chat affordance, not a theme) |
| `description.en` | Present, one line, ends with a period; quote it if it contains `: ` |
| `dsh.bundle` | Read from this repo's `package.json` — declaring only `dsh.client` is **not installable** |
| Repository age | At least **1 day** old, checked automatically |
| PR size | At most 3 entries per pull request |

Other requirements read by a maintainer, not by CI:

- The repository carries the [`dsh-plugin`](https://github.com/topics/dsh-plugin) topic.
- `cordis.patch.yml` sits at the repository root.
- The code is real and working, and the description is **accurate** — the reviewer checks the
  claims against the code. Overstating is the usual reason an entry is sent back.
- The project is maintained; dormant entries are removed.

Things the entry must not do: edit the generated READMEs by hand (they are rebuilt from
`data/plugins/*.yml`), touch another author's entry, or add an `npm:` key (the mapping from a
published package to a repository is collected from the registry automatically).

Optional, and not needed by this plugin: an `icon:` (a GitHub-hosted raster image) and a
`tarball:` (a prebuilt `.tgz` on a GitHub Release — only required when a repository cannot be
installed from source). Neither applies: the repo has no build step, and the market falls back to
the owner's avatar and to README images.

### If a reviewer asks for changes

Push to the same branch and leave one comment describing what changed. The `held: author` label
is retired only by a re-review, and the branch does not need to be rebased by the author.

## Making a release in this repository

1. Bump `version` in `package.json`.
2. Add a `CHANGELOG.md` section for it.
3. Run both gates — they also run in CI on every push:

   ```sh
   npm run check   # structure gate: client.js must be one IIFE call
   npm test        # behavioural suite: loader, stylesheet, ownership, no global leaks
   ```
4. Commit, then tag the commit and push both:

   ```sh
   git tag -a vX.Y.Z <commit> -m "X.Y.Z - <one line>"
   git push && git push --tags
   ```

The market entry does not name a version: it installs whatever the repository's default branch
holds, so a release only needs a new pull request when the **entry text** changes (description,
category, URL), not for every version.

## Verifying a release

See [`VERIFICATION.md`](VERIFICATION.md) for the environment, the exact browser probes and the
values that were observed, plus the list of behaviours that remain unverified.
