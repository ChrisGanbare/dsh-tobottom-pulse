# Changelog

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
