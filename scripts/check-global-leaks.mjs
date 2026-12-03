#!/usr/bin/env node
/*
 * Guards the rule this plugin learned the hard way: `client.js` is evaluated as a CLASSIC
 * script in the page's global scope, so any top-level `const` / `let` / `var` / `class` /
 * `function` leaks into the global lexical environment and can shadow a platform name for
 * every other script on the page. A top-level `const CSS` did exactly that: it replaced the
 * host's `CSS.escape` namespace and broke a third-party skin.
 *
 * So the implementation lives inside one IIFE, and this check fails if a declaration ever
 * reappears at brace depth 0.
 *
 * Scanner notes: strings, comments and template literals are skipped, `${...}` inside a
 * template is treated as code again, and regex literals are recognised by the usual
 * expression-position heuristic. It is a lexical check, not a parser — it exists to catch a
 * regression, not to accept arbitrary JavaScript.
 *
 * Usage: node scripts/check-global-leaks.mjs [file]
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const target = process.argv[2] === undefined ? join(root, 'client.js') : resolve(process.argv[2]);
const source = readFileSync(target, 'utf8');

/** Declarations that always leak when they appear at the top level. */
const ALWAYS = new Set(['const', 'let', 'var']);
/** Keywords that are a leak only when used as a statement, not as an expression. */
const STATEMENT_ONLY = new Set(['class', 'function']);
/** A previous significant character that means `class`/`function` starts an expression. */
const EXPRESSION_AFTER = new Set(['(', '=', ',', ':', '>', '?', '[', '!', '&', '|', '+', '-', '*', '/', '%', '~']);
/** A previous significant character after which `/` starts a regex rather than a division. */
const REGEX_AFTER = new Set([undefined, '(', ',', '=', ':', ';', '{', '}', '[', '!', '&', '|', '?', '+', '-', '*', '%', '<', '>', '~']);

const lineOf = (index) => source.slice(0, index).split('\n').length;
const columnOf = (index) => index - source.lastIndexOf('\n', index - 1);

const violations = [];
const frames = [{ kind: 'code', depth: 0 }];
let previous = null;

for (let i = 0; i < source.length;) {
  const frame = frames[frames.length - 1];
  const ch = source[i];

  if (frame.kind === 'template') {
    if (ch === '\\') { i += 2; continue; }
    if (ch === '`') { frames.pop(); i += 1; previous = '`'; continue; }
    if (ch === '$' && source[i + 1] === '{') { frames.push({ kind: 'code', depth: 0 }); i += 2; previous = '{'; continue; }
    i += 1; continue;
  }

  if (ch === '\n' || ch === '\r' || ch === ' ' || ch === '\t') { i += 1; continue; }

  if (ch === '/' && source[i + 1] === '/') {
    while (i < source.length && source[i] !== '\n') i += 1;
    continue;
  }
  if (ch === '/' && source[i + 1] === '*') {
    i += 2;
    while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
    i += 2;
    continue;
  }
  if (ch === '/' && REGEX_AFTER.has(previous)) {
    i += 1;
    let inClass = false;
    while (i < source.length) {
      const c = source[i];
      if (c === '\\') { i += 2; continue; }
      if (c === '\n') break;
      if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) { i += 1; break; }
      i += 1;
    }
    previous = '/';
    continue;
  }
  if (ch === "'" || ch === '"' || ch === '`') {
    const quote = ch;
    i += 1;
    while (i < source.length && source[i] !== quote) {
      if (source[i] === '\\') i += 1;
      i += 1;
    }
    i += 1;
    previous = quote;
    continue;
  }
  if (ch === '{') { frame.depth += 1; previous = '{'; i += 1; continue; }
  if (ch === '}') {
    if (frame.depth === 0 && frames.length > 1) { frames.pop(); i += 1; previous = '}'; continue; }
    frame.depth -= 1; previous = '}'; i += 1; continue;
  }
  if (/[A-Za-z_$]/.test(ch)) {
    let end = i;
    while (end < source.length && /[A-Za-z0-9_$]/.test(source[end])) end += 1;
    const word = source.slice(i, end);
    const topLevel = frames.length === 1 && frame.depth === 0;
    const leaks = ALWAYS.has(word)
      || (topLevel && STATEMENT_ONLY.has(word) && !EXPRESSION_AFTER.has(previous));
    if (topLevel && leaks) {
      violations.push({ word, line: lineOf(i), column: columnOf(i) });
    }
    previous = word[word.length - 1];
    i = end;
    continue;
  }

  previous = ch;
  i += 1;
}

if (violations.length === 0) {
  console.log(`ok: no top-level declarations in ${target}`);
  process.exit(0);
}

console.error(`client.js must stay inside its IIFE; found ${violations.length} top-level declaration(s):`);
for (const { word, line, column } of violations) {
  console.error(`  ${target}:${line}:${column}  ${word} ...`);
}
console.error('Wrap the implementation in the existing IIFE instead of adding a global declaration.');
process.exit(1);
