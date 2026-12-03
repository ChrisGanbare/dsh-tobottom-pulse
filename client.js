/*
 * Client half: one stylesheet that gives the chat's scroll-to-bottom button a running state.
 *
 * The Host renders that button inside the Chat frame and only while the reader is away from
 * the tail, so no slot owns it and no React surface can wrap it. This module therefore styles
 * the shipped control instead of replacing it:
 *
 *   - running  → the 34px circle widens to 42px and shows three dots (0/100/200ms waves)
 *   - hover    → it narrows back to 34px and the chevron returns, so the hit area keeps the
 *                wider width while only the visual pill shrinks (no hover flicker at the edge)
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

  /** Any Chat frame that currently owns a floating to-bottom control. */
  const FRAME = 'div:has(> div[class*="_toBottomSlot"])';
  /** Same frame while its transcript shows a live running row. */
  const RUNNING = ':has([data-chat-running]:not([data-holding]))';
  const SLOT = 'div[class*="_toBottomSlot"]';
  const BUTTON = 'button[class*="_toBottom"]';

  const ANY_BUTTON = `${FRAME} ${SLOT} ${BUTTON}`;
  const RUNNING_BUTTON = `${FRAME}${RUNNING} ${SLOT} ${BUTTON}`;

  /**
   * Dots for one running-state selector.
   * @param selector - the running button selector, already narrowed to its hover state.
   * @returns CSS rules that replace the chevron with three dots.
   */
  function dots(selector) {
    return `
  ${selector} {
    width: 42px;
    gap: 4px;
  }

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

  /* The chevron box becomes the third dot; its glyph is hidden. */
  ${selector} :is(svg, span) {
    flex: none;
    width: 4px !important;
    height: 4px !important;
    border-radius: 50%;
    background: currentColor;
    opacity: 0.7;
    overflow: hidden;
  }

  ${selector} :is(svg, span) * {
    visibility: hidden;
  }

  @media (prefers-reduced-motion: no-preference) {
    ${selector}::before {
      animation: dsh-tobottom-wave 1s steps(3, end) infinite;
    }

    ${selector}::after {
      animation: dsh-tobottom-wave 1s steps(3, end) infinite 100ms;
    }

    ${selector} :is(svg, span) {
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
    ${ANY_BUTTON} {
      transition: width 120ms ease-out;
    }

    /* Pointer devices reveal the chevron on hover, so the dots yield the hover state. */
    @media (hover: hover) {
      ${dots(`${RUNNING_BUTTON}:not(:hover)`)}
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

  const client = {
    inject: [],
    apply(ctx) {
      if (typeof document === 'undefined') return;
      // A classic script that declares a top-level `CSS` shadows the platform namespace for
      // every later script in the page. This file never does (it is one IIFE), so a shadow
      // found here is a neighbour's bug — say so once instead of failing silently later.
      if (typeof CSS !== 'object' || typeof CSS.escape !== 'function') {
        console.warn('[dsh-tobottom-pulse] the host CSS namespace is shadowed by another script');
      }
      const install = () => {
        let style = document.getElementById(STYLE_ID);
        if (style === null) {
          style = document.createElement('style');
          style.id = STYLE_ID;
          style.dataset.dshPlugin = PACKAGE;
          document.head.appendChild(style);
        }
        // A hot reload can re-run apply with a newer stylesheet while the old element is still
        // mounted; reusing it without rewriting the text would keep the previous CSS forever.
        if (style.textContent !== STYLE_TEXT) style.textContent = STYLE_TEXT;
        return () => { style?.remove(); };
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
