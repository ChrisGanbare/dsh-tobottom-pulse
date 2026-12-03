# Verification record

What was actually checked, on what, and with what output. Anything not listed under
"Verified" is unverified — do not infer it from the code.

## Environment

| Item | Value |
|---|---|
| DSH Desktop | 0.2.2-rc.5 (Electron 44 / Chromium) |
| OS | Windows 11, x64 |
| Install | profile bundle linked from this checkout (`dsh plugin` link), not from npm |
| Verified on | 2026-12-03 |

## Static gates

Run before every commit; also run by `.github/workflows/verify.yml` on each push.

```sh
node --check client.js          # syntax
node scripts/check-global-leaks.mjs   # structure gate: exactly one IIFE call
node scripts/test-client.mjs          # 15 behavioural cases in a vm page
```

Observed on 1.0.3:

- `node --check` → exit 0.
- Structure gate → `ok: … is exactly one strict-mode IIFE call`.
- Structure gate against the 1.0.0 file → exit 1, with the top-level `const` declarations it
  found (the historical layout had 11 of them).
- Ten bypass fixtures are rejected (block-scoped `var`, division after `}`, leading regex
  literal, ASI after `++` followed by `class`, CR-only comment, HTML-style comment, a declaration
  before/after the IIFE, an unclosed IIFE, a trailing `globalThis.CSS = …`); one awkward but
  correctly wrapped IIFE is accepted.
- Behaviour suite → `all tests passed`; the same suite against 1.0.0 fails 16 cases, so it is not
  a test that can never fail.

## Runtime probes (browser, via DevTools console)

The page was loaded from the installed bundle; the pointer was driven physically.

**1.0.1 — the CSS namespace stays platform-owned:**

```
typeof CSS.escape   →  "function"
String(CSS)         →  "[object CSS]"
```

Before the 1.0.1 fix the same page reported `typeof CSS.escape === "undefined"` and
`String(CSS)` returned the stylesheet text — that is the regression the structure gate and the
"globals untouched" test now guard.

**1.0.3 — the control behaves as designed while a session is running:**

```
document.getElementById('dsh-tobottom-pulse-style').textContent.length  →  7876
getComputedStyle(document.querySelector('button[class*="_toBottom"]')).width  →  "42px"
button.matches(':hover')  →  true            (pointer over the control)
button.matches(':focus-visible')  →  false
```

- Running, pointer away: 42px pill with three dots (screenshot).
- Running, pointer over: still **42px**, chevron returns; the width does not change, so the hit
  area cannot disappear from under the pointer (screenshot).
- Click: returns to the tail; the control unmounts because the reader is following again.

Screenshots are local artefacts under `%TEMP%`-equivalent `~/tmp/` on the authoring machine and
are not committed.

## Not verified

State these as untested rather than assuming them:

- Light theme, and contrast of the dots composited at `opacity: .7`.
- `prefers-reduced-motion: reduce` on a real system (the stylesheet gates animation and the width
  transition, but the rendered result was not observed).
- Touch and pen, and hybrid devices where a secondary mouse hovers a primary-touch page.
- Frame rate; only the animation's values (period, phase, amplitude) and the computed width were
  measured.
- Any DSH version other than 0.2.2-rc.5. `engines.dsh` claims `>=0.2.2-rc.5`; that is an
  assumption, not a test result.
- Two Chat views nested inside each other (see DECISIONS D5).

## Operational note: changing the bundle needs an app restart

The Host builds its client-module manifest at startup. After the bundle's files change, reloading
the window yields `404` for every plugin module (`…/client.js?rev=…`) and the plugins are skipped
with `entries did not activate`. A full quit-and-relaunch rebuilds the manifest from disk; a page
reload does not.
