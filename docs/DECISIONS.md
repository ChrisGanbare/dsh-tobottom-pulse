# Decisions

Short records of the choices that shaped this plugin, so a later reader does not have to
re-derive them. Dates are local (Asia/Shanghai).

## D1 — A CSS-override plugin instead of patching the app bundle

**Status:** accepted, 2026-12-03.

The Chat renders the scroll-to-bottom button inside `ChatView` itself; no slot exposes it, and
the Host gives no hook that owns it. Two ways exist to change it: patch the shipped client
bundle, or override the button from outside with a stylesheet.

**Decision:** ship a plugin that injects one stylesheet and leaves the host code untouched.

**Why:** DSH Desktop updates through `electron-updater` with a generic feed — the cached payload
is a full installer, and it replaces `resources/app.asar` wholesale on every update. Any patch
inside the bundle is gone after an update, and its selectors have to be re-derived against a new
minified build each time. A plugin lives in `$DSH_HOME/profiles/<profile>`, survives updates,
and its only coupling is the DOM contract recorded in D5.

**Consequences:** the plugin must tolerate the shipped DOM changing under it (see D5); a host
rename makes the effect disappear silently while the button keeps working. Upstream slot support
would remove that coupling, and remains the preferred long-term path.

## D2 — `client.js` is one strict-mode IIFE, enforced by a structure gate

**Status:** accepted, 2026-12-03. Supersedes the 1.0.0 layout.

The Host evaluates the Client module as a **classic script** in the page's global scope. Top-level
`const` / `let` / `var` / `class` / `function` therefore enter the global lexical environment.

1.0.0 declared `const CSS = '…'` for the stylesheet text. That replaced the platform `CSS`
namespace for every later script on the page: `CSS.escape` threw on every frame and a third-party
skin stopped drawing. The symptom looked like anything but a plugin bug.

**Decision:** the whole implementation lives inside one IIFE with `'use strict'`; the only
top-level construct is the call that registers the module.

**Why a gate, not a rename:** renaming the constant fixes one name, not the class. A declaration
scan is also weak — `{ var CSS = 1 }` leaks through a block, ASI can put a declaration after an
operator, CR-only comments and HTML-style comments confuse a line scanner, and regex literals
confuse brace counting.

**Consequences:** `scripts/check-global-leaks.mjs` blanks comments, strings, template literals and
regex literals, then requires the file to be exactly `[;] (function () { … })(); [;]`. Anything
else fails closed, including an unclosed IIFE. Ten bypass fixtures are checked by hand; the vm
tests in `scripts/test-client.mjs` additionally assert that loading and applying add or replace no
page global.

## D3 — The running pill keeps its 42px hit area on hover

**Status:** accepted, 2026-12-03 (replaces the narrower-on-hover behaviour of 1.0.2).

Codex narrows its control on hover from 40px to 32px, but it does so with **two boxes**: a fixed
outer hit area and an inner pill that shrinks. Its pointer never leaves the element.

**Decision:** this plugin keeps the button at 42px while running and only swaps the content
(dots → chevron) on hover.

**Why:** a stylesheet styles one box. Shrinking that box shrinks the element's own hit area, so a
pointer resting in the outer 4px band leaves the control, cancels `:hover`, widens it again and
oscillates. Reproducing Codex exactly would need an extra element inside the host's button — a
DOM write well beyond overriding styles.

**Consequences:** a 8px-wider silhouette on hover than Codex; in exchange the hit area is stable
and the flicker class is gone. `scripts/test-client.mjs` asserts the running width is not tied to
a hover selector.

## D4 — Install from GitHub source; no npm package

**Status:** accepted, 2026-12-03.

The machine's npm registry points at a mirror (`registry.npmmirror.com`) and no account is logged
in. The plugin market does not require npm: an entry is installed from its repository, and npm is
only an optional download-count source.

**Decision:** publish from the repository only; `publishConfig` is kept so a future publish is
not a rework, but nothing depends on it.

**Consequences:** no download statistics, and a fresh install runs the source directly (fine here:
plain JavaScript, no build step, no dependencies). The repository must stay installable as-is —
which is what `cordis.patch.yml` plus `dsh.bundle` provide.

## D5 — Bind to the stable DOM signals, not to a slot

**Status:** accepted, 2026-12-03.

There is no slot for the floating control, so the stylesheet has to identify it in the DOM. CSS
module class names carry a per-build hash prefix (`V4vHZW_toBottom`), so a full class name cannot
be depended on; the suffix can.

**Decision:** match `[class*="_toBottom"]` inside `div[class*="_toBottomSlot"]`, and read the
running state from the attributes the Chat already publishes: `[data-chat-running]`, absent
`[data-holding]`.

**Consequences and limits:**
- A host rename of the suffixes or attributes disables the effect silently; the button is
  untouched and keeps working.
- A running row hidden with `display: none` still counts: CSS cannot query a computed display
  value.
- Two Chat views nested inside one another cannot be told apart by CSS; the shipped layouts are
  siblings, so this is theoretical today.
- Buttons marked `disabled` or `aria-disabled="true"` are deliberately excluded, and the icon is
  only restyled while it is the button's only child, so a future badge is not squashed into a dot.
