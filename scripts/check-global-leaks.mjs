#!/usr/bin/env node
/*
 * Structure gate for `client.js`.
 *
 * The Host evaluates this file as a CLASSIC script in the page's global scope. Anything the
 * file declares at the top level lands in the global lexical environment; a former top-level
 * `const CSS` replaced the platform namespace and broke unrelated scripts on the page.
 *
 * A declaration scan cannot settle that: `{ var CSS = 1 }` leaks through a block, ASI can put
 * a declaration after an operator, CR-only comments and HTML-style comments confuse a line
 * scanner, and regex literals confuse brace counting. So this gate takes the strongest shape
 * the history allows instead of trying to enumerate leaks:
 *
 *     [;] (function () { … }) (); [;]
 *
 * The whole file must be one immediate call and nothing else. Any statement before or after it
 * fails, so `var` in a block, a stray `const`, an unclosed IIFE and a swallowed comment all
 * fail closed. Strings, template literals, regex literals and comments are blanked first, so
 * braces inside the stylesheet cannot unbalance the shape.
 *
 * Usage: node scripts/check-global-leaks.mjs [file]
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const target = process.argv[2] === undefined ? join(root, 'client.js') : resolve(process.argv[2]);
const source = readFileSync(target, 'utf8');

/** `/` starts a regex literal after these; after an identifier or `)` it is division. */
const REGEX_AFTER = new Set([undefined, '(', ',', '=', ':', ';', '{', '}', '[', '!', '&', '|', '?', '+', '-', '*', '%', '<', '>', '~', '^']);
/** Characters kept from the source; everything inside literals and comments becomes a space. */
const blank = (text) => ' '.repeat(text.length);

/**
 * Replace every literal and comment with spaces, keeping code characters in place.
 * @param text - the file contents.
 * @returns the code skeleton, same length as the input.
 */
function skeletonOf(text) {
  const out = [];
  const frames = [{ kind: 'code', depth: 0 }];
  let previous;
  let i = 0;

  while (i < text.length) {
    const frame = frames[frames.length - 1];
    const ch = text[i];

    if (frame.kind === 'template') {
      if (ch === '\\') { out.push('  '); i += 2; continue; }
      if (ch === '`') { frames.pop(); out.push(' '); i += 1; previous = '`'; continue; }
      if (ch === '$' && text[i + 1] === '{') { frames.push({ kind: 'code', depth: 0 }); out.push('  '); i += 2; previous = '{'; continue; }
      out.push(' ');
      i += 1;
      continue;
    }

    if (ch === '/' && text[i + 1] === '/') {
      let end = i;
      while (end < text.length) {
        // A classic script also ends a line comment at CR and at the Unicode line separators.
        if (text[end] === '\n' || text[end] === '\r' || text[end] === '\u2028' || text[end] === '\u2029') break;
        end += 1;
      }
      out.push(blank(text.slice(i, end)));
      i = end;
      continue;
    }
    if (ch === '/' && text[i + 1] === '*') {
      let end = i + 2;
      while (end < text.length && !(text[end] === '*' && text[end + 1] === '/')) end += 1;
      end = Math.min(text.length, end + 2);
      out.push(blank(text.slice(i, end)));
      i = end;
      continue;
    }
    if (ch === '<' && text.startsWith('<!--', i)) {
      // HTML-like comment, allowed in classic scripts.
      let end = i;
      while (end < text.length && text[end] !== '\n' && text[end] !== '\r') end += 1;
      out.push(blank(text.slice(i, end)));
      i = end;
      continue;
    }
    if (ch === '/' && REGEX_AFTER.has(previous)) {
      let end = i + 1;
      let inClass = false;
      while (end < text.length) {
        const c = text[end];
        if (c === '\\') { end += 2; continue; }
        if (c === '\n' || c === '\r') break;
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) { end += 1; break; }
        end += 1;
      }
      out.push(blank(text.slice(i, end)));
      i = end;
      previous = '/';
      continue;
    }
    if (ch === "'" || ch === '"') {
      let end = i + 1;
      while (end < text.length && text[end] !== ch) {
        if (text[end] === '\\') end += 1;
        if (text[end] === '\n' || text[end] === '\r') break;
        end += 1;
      }
      end = Math.min(text.length, end + 1);
      out.push(blank(text.slice(i, end)));
      i = end;
      previous = ch;
      continue;
    }
    if (ch === '`') {
      frames.push({ kind: 'template' });
      out.push(' ');
      i += 1;
      continue;
    }

    if (ch === '{') frame.depth += 1;
    else if (ch === '}') {
      if (frame.depth === 0 && frames.length > 1) frames.pop();
      else frame.depth -= 1;
    }

    out.push(ch);
    previous = ch;
    i += 1;
  }

  return out.join('');
}

const code = skeletonOf(source).replace(/\s+/g, '');
const shape = /^;?\(function\(\)\{[\s\S]*\}\)\(\);?$/.exec(code);

if (shape !== null) {
  console.log(`ok: ${target} is exactly one strict-mode IIFE call`);
  process.exit(0);
}

console.error(`${target} must be exactly one IIFE call: [;] (function () { … })(); [;]`);
console.error('Anything else at the top level reaches the page\'s global lexical environment.');
console.error(`  starts: ${code.slice(0, 60)}`);
console.error(`  ends:   ${code.slice(-60)}`);
process.exit(1);
