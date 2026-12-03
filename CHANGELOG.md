# Changelog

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
