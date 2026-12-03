#!/usr/bin/env node
/*
 * Behavioural tests for `client.js` without a browser and without dependencies.
 *
 * The incident this file exists for: the module is a classic script, so a top-level
 * `const CSS` replaced the page's `CSS.escape` namespace. A static scan can miss that;
 * these tests load the real file into a vm context and check the effect it has, including
 * that it leaves every global exactly as it found it.
 *
 * Usage: node scripts/test-client.mjs
 */
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const target = process.argv[2] === undefined ? join(root, 'client.js') : process.argv[2];
const source = readFileSync(target, 'utf8');
const STYLE_ID = 'dsh-tobottom-pulse-style';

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
function page({ loader = true } = {}) {
  const styles = [];
  const registered = [];
  const nativeCSS = { escape: () => 'native', supports: () => true };
  const document = {
    head: {
      appendChild(element) { styles.push(element); },
    },
    getElementById(id) { return styles.find((element) => element.id === id) ?? null; },
    createElement(tagName) {
      return {
        tagName,
        id: '',
        dataset: {},
        textContent: '',
        remove() {
          const at = styles.indexOf(this);
          if (at >= 0) styles.splice(at, 1);
        },
      };
    },
  };
  const window = loader
    ? { __ModuleLoader__: { load: (module) => registered.push(module) } }
    : {};
  const context = vm.createContext({ console, CSS: nativeCSS, window, document });
  return { context, styles, registered, nativeCSS };
}

function load(target) {
  vm.runInContext(source, target.context, { filename: 'client.js' });
  assert(target.registered.length === 1, `expected one registration, got ${target.registered.length}`);
  return target.registered[0];
}

const boot = () => {
  const target = page();
  const registration = load(target);
  const plugin = registration.factory();
  return { target, registration, plugin };
};

test('registers exactly one module under the package id', () => {
  const { registration } = boot();
  assert(registration.id === 'dsh-tobottom-pulse', `id is ${registration.id}`);
  assert(typeof registration.factory === 'function', 'factory is not callable');
});

test('factory returns the client plugin shape', () => {
  const { plugin } = boot();
  assert(typeof plugin.apply === 'function', 'apply missing');
  assert(Array.isArray(plugin.inject), 'inject is not an array');
});

test('apply installs one owned stylesheet', () => {
  const { target, plugin } = boot();
  plugin.apply({});
  assert(target.styles.length === 1, `expected one style element, got ${target.styles.length}`);
  const [style] = target.styles;
  assert(style.id === STYLE_ID, `id is ${style.id}`);
  assert(style.dataset.dshPlugin === 'dsh-tobottom-pulse', 'owner attribute missing');
});

test('stylesheet targets the published running row and stable class suffixes', () => {
  const { target, plugin } = boot();
  plugin.apply({});
  const css = target.styles[0].textContent;
  for (const needle of ['[data-chat-running]:not([data-holding])', '_toBottomSlot', '_toBottom', ':has(']) {
    assert(css.includes(needle), `stylesheet misses ${needle}`);
  }
});

test('stylesheet keeps the running cadence and the hit-area rule', () => {
  const { target, plugin } = boot();
  plugin.apply({});
  const css = target.styles[0].textContent;
  for (const needle of ['width: 42px', 'gap: 4px', 'steps(3, end)', '100ms', '200ms', 'prefers-reduced-motion']) {
    assert(css.includes(needle), `stylesheet misses ${needle}`);
  }
});

test('apply twice keeps one stylesheet and refreshes a stale copy', () => {
  const { target, plugin } = boot();
  plugin.apply({});
  target.styles[0].textContent = 'stale';
  plugin.apply({});
  assert(target.styles.length === 1, `expected one style element, got ${target.styles.length}`);
  assert(target.styles[0].textContent.includes('_toBottom'), 'stylesheet was not refreshed');
});

test('the ctx.effect disposer removes the stylesheet', () => {
  const { target, plugin } = boot();
  const disposers = [];
  plugin.apply({ effect: (register) => { disposers.push(register()); } });
  assert(target.styles.length === 1, 'effect path did not install');
  disposers[0]();
  assert(target.styles.length === 0, 'disposer left the stylesheet mounted');
});

test('apply without ctx.effect still installs (fallback path)', () => {
  const { target, plugin } = boot();
  plugin.apply({});
  assert(target.styles.length === 1, 'fallback path did not install');
});

test('loading leaves the page globals untouched', () => {
  const target = page();
  const before = vm.runInContext('Object.keys(globalThis).sort().join(",")', target.context);
  load(target);
  const after = vm.runInContext('Object.keys(globalThis).sort().join(",")', target.context);
  assert(before === after, `globals changed: ${before} -> ${after}`);
  assert(vm.runInContext('CSS', target.context) === target.nativeCSS, 'CSS namespace was replaced');
  assert(vm.runInContext('typeof CSS.escape', target.context) === 'function', 'CSS.escape disappeared');
  assert(!vm.runInContext('String(CSS)', target.context).includes('dsh-tobottom-wave'), 'CSS stringified to the stylesheet');
});

test('loading without a module loader does not throw', () => {
  const target = page({ loader: false });
  vm.runInContext(source, target.context, { filename: 'client.js' });
  assert(target.registered.length === 0, 'registered without a loader');
});

if (failed > 0) {
  console.error(`\n${failed} test(s) failed`);
  process.exit(1);
}
console.log('\nall tests passed');
