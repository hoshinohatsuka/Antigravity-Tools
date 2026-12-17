'use strict';

/**
 * @file Proper character-level CSS lexer & scoper to rebuild
 * `Antigravity-Dream-Skin/assets/community-kit/community-theme.css` cleanly from
 * read-only `clone-projects/antigravity-community-kit/project/theme/dist/theme.css`.
 * Eliminates naive regex corruption (`html ... html`, `html ... @media`, broken comment commas).
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const SRC_CSS = path.resolve(ROOT, '../clone-projects/antigravity-community-kit/project/theme/dist/theme.css');
const OUT_CSS = path.join(ROOT, 'Antigravity-Dream-Skin/assets/community-kit/community-theme.css');
const SCOPE_ATTR = '[data-agy-community-theme]:not([data-agy-community-theme="off"])';
const SCOPE_ROOT = `html${SCOPE_ATTR}`;

function remapSelectorText(raw) {
  return String(raw || '')
    .replace(/\bdata-agy-theme\b/g, 'data-agy-community-theme')
    .replace(/\bdata-agy-dark\b/g, 'data-agy-ck-dark')
    .replace(/\bdata-agy-chat\b/g, 'data-agy-ck-chat')
    .replace(/\bdata-agy-motion\b/g, 'data-agy-ck-motion')
    .replace(/\bdata-agy-scope\b/g, 'data-agy-ck-scope')
    .replace(/\bdata-agy-browser-hole\b/g, 'data-agy-ck-browser-hole')
    .replace(/\bdata-agy-has-hole\b/g, 'data-agy-ck-browser-hole')
    .replace(/everforest/gi, 'kanagawa')
    .replace(/yuhaojie217|y217/gi, 'community-kit');
}

function splitTopLevelSelectors(selectorText) {
  const parts = [];
  let cur = '';
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote = '';
  let i = 0;
  while (i < selectorText.length) {
    const ch = selectorText[i];
    if (quote) {
      cur += ch;
      if (ch === '\\' && i + 1 < selectorText.length) {
        cur += selectorText[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = '';
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      i += 1;
      continue;
    }
    if (ch === '/' && selectorText[i + 1] === '*') {
      const end = selectorText.indexOf('*/', i + 2);
      const comment = end >= 0 ? selectorText.slice(i, end + 2) : selectorText.slice(i);
      cur += comment.replace(/:has\(/gi, ':has-free');
      i = end >= 0 ? end + 2 : selectorText.length;
      continue;
    }
    if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);

    if (ch === ',' && parenDepth === 0 && bracketDepth === 0) {
      const trimmed = cur.trim();
      if (trimmed) parts.push(trimmed);
      cur = '';
    } else {
      cur += ch;
    }
    i += 1;
  }
  const tail = cur.trim();
  if (tail) parts.push(tail);
  return parts;
}

function stripLeadingComments(sel) {
  const comments = [];
  let rest = sel.trimStart();
  while (rest.startsWith('/*')) {
    const end = rest.indexOf('*/', 2);
    if (end < 0) break;
    comments.push(rest.slice(0, end + 2));
    rest = rest.slice(end + 2).trimStart();
  }
  return { prefixComments: comments.length ? `${comments.join('\n')}\n` : '', clean: rest };
}

function scopeSingleSelector(rawSel) {
  const { prefixComments, clean } = stripLeadingComments(rawSel);
  if (!clean) return prefixComments;
  let sel = remapSelectorText(clean);

  // Drop uninitialized :root:not([data-agy-community-theme]) & :has(...)
  if (/:has\(/i.test(sel)) return '';
  if (/^(?::root|html):not\(\[data-agy-community-theme\]\)/i.test(sel)) return '';
  if (sel.includes('[data-agy-community-theme="off"]')) return '';

  // Leading `html` or `:root` selector -> attach scope on the root element itself (zero `html ... html`)
  const rootMatch = /^(html|:root)(?=$|[\s.:#\[>+~,])([\s\S]*)$/i.exec(sel);
  if (rootMatch) {
    const tail = rootMatch[2] || '';
    const headEndMatch = /^([^\s>+~,]*)/.exec(tail);
    const compoundHead = headEndMatch ? headEndMatch[1] : '';
    const restAfterCompound = tail.slice(compoundHead.length);
    const normalizedCompound = compoundHead.replace(/:not\(\[data-agy-community-theme="off"\]\)/gi, '');

    if (/\[data-agy-community-theme=/i.test(normalizedCompound)) {
      return `${prefixComments}html${normalizedCompound}${restAfterCompound}`;
    }
    return `${prefixComments}${SCOPE_ROOT}${normalizedCompound}${restAfterCompound}`;
  }

  return `${prefixComments}${SCOPE_ROOT} ${sel}`;
}

function findMatchingBrace(css, openPos) {
  let depth = 0;
  let quote = '';
  for (let i = openPos; i < css.length; i += 1) {
    const ch = css[i];
    if (quote) {
      if (ch === '\\' && i + 1 < css.length) {
        i += 1;
        continue;
      }
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end >= 0 ? end + 1 : css.length;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return css.length - 1;
}

function transformCssBlock(cssText) {
  const out = [];
  let i = 0;
  const n = cssText.length;

  while (i < n) {
    const ch = cssText[i];
    if (/\s/.test(ch)) {
      out.push(ch);
      i += 1;
      continue;
    }
    if (ch === '/' && cssText[i + 1] === '*') {
      const end = cssText.indexOf('*/', i + 2);
      const comment = end >= 0 ? cssText.slice(i, end + 2) : cssText.slice(i);
      out.push(
        comment
          .replace(/data-agy-theme/g, 'data-agy-community-theme')
          .replace(/data-agy-has-hole/g, 'data-agy-ck-browser-hole')
          .replace(/:has\(/gi, ':has-free(')
          .replace(/yuhaojie217|y217/gi, 'community-kit')
      );
      i = end >= 0 ? end + 2 : n;
      continue;
    }

    // Scan header up to `{` or statement `;`
    let headerEnd = i;
    let quote = '';
    let sep = '';
    while (headerEnd < n) {
      const c = cssText[headerEnd];
      if (quote) {
        if (c === '\\' && headerEnd + 1 < n) {
          headerEnd += 2;
          continue;
        }
        if (c === quote) quote = '';
        headerEnd += 1;
        continue;
      }
      if (c === '"' || c === "'") {
        quote = c;
        headerEnd += 1;
        continue;
      }
      if (c === '/' && cssText[headerEnd + 1] === '*') {
        const end = cssText.indexOf('*/', headerEnd + 2);
        headerEnd = end >= 0 ? end + 2 : n;
        continue;
      }
      if (c === '{' || c === ';') {
        sep = c;
        break;
      }
      headerEnd += 1;
    }

    const header = cssText.slice(i, headerEnd).trim();
    if (!sep || sep === ';') {
      if (header) out.push(`${remapSelectorText(header)};\n`);
      i = headerEnd + 1;
      continue;
    }

    const closeBrace = findMatchingBrace(cssText, headerEnd);
    const body = cssText.slice(headerEnd + 1, closeBrace);
    i = closeBrace + 1;

    if (!header) continue;

    if (header.startsWith('@')) {
      const lower = header.toLowerCase();
      if (lower.startsWith('@media') || lower.startsWith('@supports') || lower.startsWith('@layer') || lower.startsWith('@container')) {
        out.push(`${remapSelectorText(header)} {\n${transformCssBlock(body)}\n}\n`);
      } else {
        // @property, @keyframes, @font-face -> preserve verbatim without HTML selector prefixing
        out.push(`${remapSelectorText(header)} {${remapSelectorText(body)}}\n`);
      }
      continue;
    }

    const selectors = splitTopLevelSelectors(header);
    const scopedSelectors = selectors.map(scopeSingleSelector).filter(Boolean);
    if (scopedSelectors.length === 0) continue;
    const cleanBody = body.replace(/yuhaojie217|y217/gi, 'community-kit');
    out.push(`${scopedSelectors.join(',\n')} {${cleanBody}}\n`);
  }

  return out.join('');
}

function rebuildCommunityThemeCss() {
  const src = fs.readFileSync(SRC_CSS, 'utf8');
  const rebuilt = transformCssBlock(src);
  fs.writeFileSync(OUT_CSS, rebuilt, 'utf8');
  return { srcBytes: Buffer.byteLength(src, 'utf8'), outBytes: Buffer.byteLength(rebuilt, 'utf8'), outPath: OUT_CSS };
}

if (require.main === module) {
  const res = rebuildCommunityThemeCss();
  const text = fs.readFileSync(res.outPath, 'utf8');
  const opens = (text.match(/\{/g) || []).length;
  const closes = (text.match(/\}/g) || []).length;
  const badDescendantHtml = (text.match(/html\[data-agy-community-theme\][^,\n{}]*[ \t]+html(?=[\s.#:\[])/g) || []).length;
  const badAtPrefix = (text.match(/html\[data-agy-community-theme\][^{}\n]*@/g) || []).length;
  const hasCount = (text.match(/:has\(/g) || []).length;
  console.log(JSON.stringify({ ...res, opens, closes, badDescendantHtml, badAtPrefix, hasCount }, null, 2));
  if (opens !== closes || badDescendantHtml !== 0 || badAtPrefix !== 0 || hasCount !== 0) {
    process.exitCode = 1;
  }
}

module.exports = { rebuildCommunityThemeCss, transformCssBlock };
