# Changelog

## 1.0.3 — 2026-12-03

- Fix: the running pill no longer narrows on hover. Narrowing changed the button's own hit
  area, so a pointer resting in the outer band could leave the control, cancel the hover and
  widen it again — an oscillation. The pill now stays 42 px and only its content changes.
  Codex gets away with narrowing because it uses a two-box control; a stylesheet cannot split
  hit area from painting without adding markup this plugin must not add.
- Fix: two activations share one stylesheet and the last disposer removes it; an earlier
  disposer can no longer strip CSS a live activation still needs, and a foreign node that
  happens to carry the stylesheet id is never adopted, rewritten or deleted.
- Fix: the middle dot now runs on the 100 ms phase and the trailing dot on 200 ms.
- Fix: disabled buttons keep their shipped appearance, and the icon is only restyled when it
  is the button's only child, so a future badge cannot be squashed into a dot.
- Fix: the CSS-namespace diagnostic can no longer throw before the stylesheet installs.
- Change: `npm run check` is now a structure gate — the file must be exactly one IIFE call —
  instead of a declaration scan that a block-scoped `var`, an ASI continuation, a regex
  literal, a CR-only comment or an HTML-style comment could each slip past.
- Add: `.github/workflows/verify.yml` runs the gate and the test suite on every push.

## 1.0.2 — 2026-12-03

- Fix: re-applying the module (hot reload, reinstall) now rewrites the stylesheet instead of
  reusing the one already mounted. Before this, a changed sheet survived from the old build
  until a full page reload.
- Fix: loading without `window.__ModuleLoader__` no longer throws. A plain import or a test
  harness now registers nothing instead of failing at evaluation time.
- Add: `npm test` loads the real `client.js` into a vm page and asserts the registration shape,
  the installed stylesheet, idempotent apply, `ctx.effect` disposal, the no-loader path, and
  that the module adds or replaces no page global. The 1.0.0 `const CSS` shadow fails this suite.

## 1.0.1 — 2026-12-03

- Fix: the stylesheet text is no longer held in a top-level `const CSS`. `client.js` is a classic
  script, so that declaration entered the page's global lexical environment and shadowed the
  platform `CSS` namespace for every other script — `CSS.escape` / `CSS.supports` threw across the
  page and a third-party skin stopped drawing parts of its UI. The implementation is now one
  IIFE with `'use strict'`.
- Add: `npm run check` (`scripts/check-global-leaks.mjs`) fails when a declaration reappears at
  brace depth 0.
- Add: a one-time console warning when the plugin starts on a page whose `CSS` namespace is
  already shadowed by another script.

## 1.0.0 — 2026-12-03

- First release: three-dot running state on the chat's scroll-to-bottom button, arrow on hover.
