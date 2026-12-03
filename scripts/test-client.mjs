#!/usr/bin/env node
/*
 * Behavioural tests for `client.js` without a browser and without dependencies.
 *
 * The incident this file exists for: the module is a classic script, so a top-level
 * `const CSS` replaced the page's `CSS.escape` namespace. Static shape checking covers the
 * file's structure; these tests load the real file into a vm page and check the effect it
 * has, including that it leaves every global exactly as it found it.
 *
 * Usage: node scripts/test-client.mjs [file]
 */
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const target = process.argv[2] === undefined ? join(root, 'client.js') : process.argv[2];
const source = readFileSync(target, 'utf8');
const STYLE_ID = 'dsh-tobottom-pulse-style';
const OWNER = 'dsh-tobottom-pulse';

let failed = 0;
const test = (name, body) => {
  try {
    body();
    console.log(`ok    ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${name}\n      ${error.message}`);
  }
};
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

/** A page-shaped vm context: native CSS namespace, a document, and the module loader. */
function page({ loader = true, seed = [] } = {}) {
  const styles = seed.slice();
  const registered = [];
  const nativeCSS = { escape: () => 'native', supports: () => true };

  const makeElement = () => {
    const element = {
      id: '',
      dataset: {},
      textContent: '',
      connected: false,
      get isConnected() { return element.connected; },
      remove() {
        const at = styles.indexOf(element);
        if (at >= 0) styles.splice(at, 1);
        element.connected = false;
      },
    };
    return element;
  };

  const document = {
    head: {
      appendChild(element) {
        element.connected = true;
        styles.push(element);
      },
    },
    getElementById(id) { return styles.find((element) => element.id === id) ?? null; },
    createElement() { return makeElement(); },
  };
  const window = loader
    ? { __ModuleLoader__: { load: (module) => registered.push(module) } }
    : {};
  const context = vm.createContext({ console, CSS: nativeCSS, window, document });
  return { context, styles, registered, nativeCSS, makeElement };
}

function load(pageRef) {
  vm.runInContext(source, pageRef.context, { filename: 'client.js' });
  assert(pageRef.registered.length === 1, `expected one registration, got ${pageRef.registered.length}`);
  return pageRef.registered[0];
}

const boot = (options) => {
  const pageRef = page(options);
  const registration = load(pageRef);
  return { pageRef, registration, plugin: registration.factory() };
};

test('registers exactly one module under the package id', () => {
  const { registration } = boot();
  assert(registration.id === OWNER, `id is ${registration.id}`);
  assert(typeof registration.factory === 'function', 'factory is not callable');
});

test('factory returns the client plugin shape', () => {
  const { plugin } = boot();
  assert(typeof plugin.apply === 'function', 'apply missing');
  assert(Array.isArray(plugin.inject), 'inject is not an array');
});

test('apply installs one owned stylesheet', () => {
  const { pageRef, plugin } = boot();
  plugin.apply({});
  assert(pageRef.styles.length === 1, `expected one style element, got ${pageRef.styles.length}`);
  const [style] = pageRef.styles;
  assert(style.id === STYLE_ID, `id is ${style.id}`);
  assert(style.dataset.dshPlugin === OWNER, 'owner attribute missing');
  assert(style.isConnected === true, 'stylesheet was not attached');
});

test('stylesheet targets the published running row and stable class suffixes', () => {
  const { pageRef, plugin } = boot();
  plugin.apply({});
  const css = pageRef.styles[0].textContent;
  for (const needle of ['[data-chat-running]:not([data-holding])', '_toBottomSlot', '_toBottom', ':has(']) {
    assert(css.includes(needle), `stylesheet misses ${needle}`);
  }
});

test('stylesheet keeps the running width, gap and cadence', () => {
  const { pageRef, plugin } = boot();
  plugin.apply({});
  const css = pageRef.styles[0].textContent;
  for (const needle of ['width: 42px', 'gap: 4px', 'steps(3, end)', 'prefers-reduced-motion']) {
    assert(css.includes(needle), `stylesheet misses ${needle}`);
  }
});

test('the running width is not tied to hover (hit area never shrinks)', () => {
  const { pageRef, plugin } = boot();
  plugin.apply({});
  const css = pageRef.styles[0].textContent;
  const at = css.indexOf('width: 42px');
  assert(at >= 0, 'no running width rule');
  const selector = css.slice(css.lastIndexOf('}', at) + 1, at);
  assert(!selector.includes(':hover'), `width rule sits in a hover selector: ${selector.trim()}`);
});

test('dot delays run left, middle, right', () => {
  const { pageRef, plugin } = boot();
  plugin.apply({});
  const css = pageRef.styles[0].textContent;
  const middle = css.search(/> :is\(svg, span\):only-child \{\s*animation:[^;]*100ms/);
  const trailing = css.search(/::after \{\s*animation:[^;]*200ms/);
  assert(middle >= 0, 'middle dot is not on the 100ms phase');
  assert(trailing >= 0, 'trailing dot is not on the 200ms phase');
  assert(middle < trailing, 'middle dot should lead the trailing dot');
});

test('disabled controls and extra children are left alone', () => {
  const { pageRef, plugin } = boot();
  plugin.apply({});
  const css = pageRef.styles[0].textContent;
  for (const needle of [':not(:disabled)', ':not([aria-disabled="true"])', ':only-child']) {
    assert(css.includes(needle), `stylesheet misses ${needle}`);
  }
});

test('apply twice keeps one stylesheet and refreshes a stale copy', () => {
  const { pageRef, plugin } = boot();
  plugin.apply({});
  pageRef.styles[0].textContent = 'stale';
  plugin.apply({});
  assert(pageRef.styles.length === 1, `expected one style element, got ${pageRef.styles.length}`);
  assert(pageRef.styles[0].textContent.includes('_toBottom'), 'stylesheet was not refreshed');
});

test('two activations share one stylesheet; the last disposer removes it', () => {
  const { pageRef, plugin } = boot();
  const disposers = [];
  const ctx = { effect: (register) => { disposers.push(register()); } };
  plugin.apply(ctx);
  plugin.apply(ctx);
  assert(pageRef.styles.length === 1, `expected one style element, got ${pageRef.styles.length}`);
  disposers[0]();
  assert(pageRef.styles.length === 1, 'one activation released and still removed the stylesheet');
  disposers[1]();
  assert(pageRef.styles.length === 0, 'last activation left the stylesheet mounted');
});

test('a foreign node with the same id is never adopted or removed', () => {
  const { pageRef, plugin } = boot();
  const foreign = pageRef.makeElement();
  foreign.id = STYLE_ID;
  foreign.textContent = 'foreign';
  foreign.connected = true;
  pageRef.styles.unshift(foreign);
  const disposers = [];
  plugin.apply({ effect: (register) => { disposers.push(register()); } });
  assert(pageRef.styles.length === 2, 'the foreign node was reused instead of a plugin stylesheet');
  assert(foreign.textContent === 'foreign', 'the foreign node was rewritten');
  disposers[0]();
  assert(pageRef.styles.includes(foreign), 'disposing removed the foreign node');
});

test('the ctx.effect disposer removes the stylesheet', () => {
  const { pageRef, plugin } = boot();
  const disposers = [];
  plugin.apply({ effect: (register) => { disposers.push(register()); } });
  assert(pageRef.styles.length === 1, 'effect path did not install');
  disposers[0]();
  assert(pageRef.styles.length === 0, 'disposer left the stylesheet mounted');
});

test('apply without ctx.effect still installs (fallback path)', () => {
  const { pageRef, plugin } = boot();
  plugin.apply({});
  assert(pageRef.styles.length === 1, 'fallback path did not install');
});

test('loading leaves the page globals untouched', () => {
  const pageRef = page();
  const before = vm.runInContext('Object.keys(globalThis).sort().join(",")', pageRef.context);
  load(pageRef);
  const after = vm.runInContext('Object.keys(globalThis).sort().join(",")', pageRef.context);
  assert(before === after, `globals changed: ${before} -> ${after}`);
  assert(vm.runInContext('CSS', pageRef.context) === pageRef.nativeCSS, 'CSS namespace was replaced');
  assert(vm.runInContext('typeof CSS.escape', pageRef.context) === 'function', 'CSS.escape disappeared');
  assert(!vm.runInContext('String(CSS)', pageRef.context).includes('dsh-tobottom-wave'), 'CSS stringified to the stylesheet');
});

test('apply adds no page global', () => {
  const { pageRef, plugin } = boot();
  const before = vm.runInContext('Object.keys(globalThis).sort().join(",")', pageRef.context);
  plugin.apply({});
  const after = vm.runInContext('Object.keys(globalThis).sort().join(",")', pageRef.context);
  assert(before === after, `apply changed globals: ${before} -> ${after}`);
});

test('loading without a module loader does not throw', () => {
  const pageRef = page({ loader: false });
  vm.runInContext(source, pageRef.context, { filename: 'client.js' });
  assert(pageRef.registered.length === 0, 'registered without a loader');
});

if (failed > 0) {
  console.error(`\n${failed} test(s) failed`);
  process.exit(1);
}
console.log('\nall tests passed');
