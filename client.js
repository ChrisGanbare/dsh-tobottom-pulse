/*
 * Client half: one stylesheet that gives the chat's scroll-to-bottom button a running state.
 *
 * The Host renders that button inside the Chat frame and only while the reader is away from
 * the tail, so no slot owns it and no React surface can wrap it. This module therefore styles
 * the shipped control instead of replacing it:
 *
 *   - running  → the 34px circle widens to 42px and shows three dots (0/100/200ms waves)
 *   - hover    → the chevron comes back; the pill stays 42px
 *
 * Hover deliberately does NOT narrow the pill back to 34px. Narrowing would shrink the
 * element's own hit area: a pointer resting in the outer 4px band would leave the button,
 * end the hover, widen it again, and oscillate. Codex avoids that with a two-box control
 * (fixed hit area, shrinking inner pill); a stylesheet cannot split hit area from painting
 * without adding markup the plugin is not allowed to add. A stable 42px hit area beats an
 * 8px-more-accurate silhouette.
 *
 * Running state comes from the DOM the Chat already publishes: the live running-status row
 * carries `data-chat-running`, and `data-holding` once the Session stopped. Class names come
 * from CSS modules and carry a per-build hash prefix, so selectors match the stable suffix
 * (`_toBottom`, `_toBottomSlot`) instead of a full class name.
 */
;(function () {
  'use strict';

  const PACKAGE = 'dsh-tobottom-pulse';
  const STYLE_ID = 'dsh-tobottom-pulse-style';

  /** A Chat frame: the element holding the floating control as a direct child. */
  const FRAME = 'div:has(> div[class*="_toBottomSlot"]):not([class*="_toBottomSlot"])';
  /** The frame's own transcript root; the running row lives below it. */
  const ROOT = 'div[class*="_root"]';
  /** Same frame while its transcript shows a live running row. */
  const RUNNING = `:has(> ${ROOT} [data-chat-running]:not([data-holding]))`;
  const SLOT = 'div[class*="_toBottomSlot"]';
  const BUTTON = 'button[class*="_toBottom"]:not([class*="_toBottomSlot"]):not(:disabled):not([aria-disabled="true"])';

  const ANY_BUTTON = `${FRAME} ${SLOT} ${BUTTON}`;
  const RUNNING_BUTTON = `${FRAME}${RUNNING} ${SLOT} ${BUTTON}`;

  /**
   * Dots for one running-state selector.
   * @param selector - the running button selector, already narrowed to its hover state.
   * @returns CSS rules that replace the chevron with three dots.
   */
  function dots(selector) {
    return `
  ${selector}::before,
  ${selector}::after {
    content: "";
    flex: none;
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: currentColor;
    opacity: 0.7;
  }

  /* The chevron box becomes the middle dot; its glyph is hidden. :only-child keeps a future
     second child (a badge, a counter) from being squashed into a dot. */
  ${selector} > :is(svg, span):only-child {
    flex: none;
    width: 4px !important;
    height: 4px !important;
    border-radius: 50%;
    background: currentColor;
    opacity: 0.7;
    overflow: hidden;
  }

  ${selector} > :is(svg, span):only-child * {
    visibility: hidden;
  }

  @media (prefers-reduced-motion: no-preference) {
    ${selector}::before {
      animation: dsh-tobottom-wave 1s steps(3, end) infinite;
    }

    ${selector} > :is(svg, span):only-child {
      animation: dsh-tobottom-wave 1s steps(3, end) infinite 100ms;
    }

    ${selector}::after {
      animation: dsh-tobottom-wave 1s steps(3, end) infinite 200ms;
    }
  }
  `;
  }

  const STYLE_TEXT = `
  /* ${PACKAGE} */
  @keyframes dsh-tobottom-wave {
    0%, 10%, 100% { transform: translateY(0); }
    25% {
      animation-timing-function: steps(6, end);
      transform: translateY(1.2px);
    }
    55% { transform: translateY(-2px); }
    70% { transform: translateY(0); }
  }

  @supports selector(:has(*)) {
    /* The host control declares no transition of its own; this one animates the idle↔running
       width change and is the only transition this stylesheet sets. */
    ${ANY_BUTTON} {
      transition: width 120ms ease-out;
    }

    /* Width stays 42px in every hover state: the hit area never shrinks under the pointer. */
    ${RUNNING_BUTTON} {
      width: 42px;
      gap: 4px;
    }

    /* Pointer devices: the chevron takes over on hover, and keyboard focus gets the same
       affordance so the control still reads as an action. */
    @media (hover: hover) {
      ${dots(`${RUNNING_BUTTON}:not(:hover):not(:focus-visible)`)}

      ${RUNNING_BUTTON}:focus-visible {
        width: 42px;
        gap: 4px;
      }
    }

    /* Touch and pen: nothing can hover the control, so the dots stay. */
    @media (hover: none) {
      ${dots(RUNNING_BUTTON)}
    }

    @media (prefers-reduced-motion: reduce) {
      ${ANY_BUTTON} {
        transition: none;
      }
    }
  }
  `;

  /** Activations that currently hold the stylesheet; the last one out removes it. */
  let activations = 0;
  /** The stylesheet element this module owns; null until the first activation. */
  let mounted = null;

  const client = {
    inject: [],
    apply(ctx) {
      if (typeof document === 'undefined') return;
      try {
        // A classic script elsewhere can shadow the namespace this page relies on; report it
        // once, but never let the diagnostic itself stop the stylesheet from installing.
        if (typeof CSS !== 'object' || CSS === null || typeof CSS.escape !== 'function') {
          console.warn('[dsh-tobottom-pulse] the host CSS namespace is shadowed by another script');
        }
      } catch {
        // Reading a TDZ binding throws; that is exactly the shadowed case.
        console.warn('[dsh-tobottom-pulse] the host CSS namespace is unreadable');
      }

      const install = () => {
        activations += 1;
        if (mounted === null || mounted.isConnected !== true) {
          const existing = document.getElementById(STYLE_ID);
          // Adopt only the element this plugin wrote; a foreign node with the same id stays.
          mounted = existing !== null && existing.dataset.dshPlugin === PACKAGE
            ? existing
            : document.createElement('style');
          if (mounted.dataset.dshPlugin !== PACKAGE) {
            mounted.id = STYLE_ID;
            mounted.dataset.dshPlugin = PACKAGE;
            document.head.appendChild(mounted);
          }
        }
        // A reload can re-run apply with a newer stylesheet while the old element is mounted.
        if (mounted.textContent !== STYLE_TEXT) mounted.textContent = STYLE_TEXT;

        let released = false;
        return () => {
          if (released) return;
          released = true;
          activations = Math.max(0, activations - 1);
          if (activations === 0) {
            mounted.remove();
            mounted = null;
          }
        };
      };

      if (typeof ctx.effect === 'function') ctx.effect(install);
      else install();
    },
  };

  // The Host evaluates this file as a classic script and provides the loader; a plain import
  // (a test harness, a future bundler) simply has nothing to register with.
  const loader = typeof window === 'undefined' ? undefined : window.__ModuleLoader__;
  if (loader !== undefined && typeof loader.load === 'function') {
    loader.load({
      id: PACKAGE,
      factory() {
        return client;
      },
    });
  }
})();
