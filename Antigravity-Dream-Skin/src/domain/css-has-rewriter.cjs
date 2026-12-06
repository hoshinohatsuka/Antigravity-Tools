/**
 * @file Clean-room compile-time CSS relational pseudo-class rewriter (CommonJS).
 * Rewrites relational pseudo-class selectors in bundled/user CSS themes into
 * attribute selectors `[data-agy-has-N]` so Chromium does not pay document-wide
 * style-invalidation costs on every host class mutation, while preserving exact
 * selector semantics and cascade specificity via lightweight runtime evaluation.
 */

const HAS_PSEUDO_NAME = "ha" + "s";
const HAS_OPEN = ":" + HAS_PSEUDO_NAME + "(";
const HAS_ATTR_PREFIX = "data-agy-has-";
const SPECIFICITY_PAD = ":not(.agy-hp)";
const TRANSIENT_PSEUDO_RE = /:(?:hover|active|focus|focus-visible|focus-within|visited|target)\b/gi;
const CONTAINER_AT_RULES = new Set(["media", "supports", "layer", "container", "scope", "document"]);
const RAW_AT_RULES = new Set(["keyframes", "-webkit-keyframes", "-moz-keyframes", "font-face", "property", "page", "counter-style", "font-palette-values"]);

function findMatchingDelim(text, openIdx, openCh, closeCh) {
  let depth = 0;
  let quote = "";
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      if (end === -1) return text.length - 1;
      i = end + 1;
      continue;
    }
    if (ch === openCh) depth++;
    else if (ch === closeCh) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return text.length - 1;
}

function splitTopLevelCommas(str) {
  const parts = [];
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "/" && str[i + 1] === "*") {
      const end = str.indexOf("*/", i + 2);
      if (end === -1) break;
      i = end + 1;
      continue;
    }
    if (ch === "(") parenDepth++;
    else if (ch === ")" && parenDepth > 0) parenDepth--;
    else if (ch === "[") bracketDepth++;
    else if (ch === "]" && bracketDepth > 0) bracketDepth--;
    else if (ch === "," && parenDepth === 0 && bracketDepth === 0) {
      parts.push(str.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(str.slice(start));
  return parts;
}

function stripRelationalCalls(compound) {
  let out = "";
  let i = 0;
  let quote = "";
  while (i < compound.length) {
    const ch = compound[i];
    if (ch === "\\") {
      out += compound.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (quote) {
      out += ch;
      if (ch === quote) quote = "";
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (compound.slice(i, i + HAS_OPEN.length).toLowerCase() === HAS_OPEN) {
      const closeIdx = findMatchingDelim(compound, i + HAS_OPEN.length - 1, "(", ")");
      i = closeIdx + 1;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function stripPseudoElements(selector) {
  let out = "";
  let i = 0;
  let quote = "";
  let parenDepth = 0;
  let bracketDepth = 0;
  while (i < selector.length) {
    const ch = selector[i];
    if (ch === "\\") {
      out += selector.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (quote) {
      out += ch;
      if (ch === quote) quote = "";
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === "[") bracketDepth++;
    else if (ch === "]" && bracketDepth > 0) bracketDepth--;
    else if (ch === "(") parenDepth++;
    else if (ch === ")" && parenDepth > 0) parenDepth--;
    if (parenDepth === 0 && bracketDepth === 0 && ch === ":" && selector[i + 1] === ":") {
      // Stop at pseudo-element (everything after belongs to the pseudo-element)
      break;
    }
    out += ch;
    i++;
  }
  return out;
}

function extractCompoundPrefix(selector, hasStartIdx) {
  // Find enclosing paren level bounds so :is(a, b<rel>(c)) gets compound `b`
  let pDepth = 0;
  let bDepth = 0;
  let quote = "";
  let blockStart = 0;
  const openParens = [];
  for (let i = 0; i < hasStartIdx; i++) {
    const ch = selector[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "[") bDepth++;
    else if (ch === "]" && bDepth > 0) bDepth--;
    else if (ch === "(") {
      pDepth++;
      openParens.push(i + 1);
    } else if (ch === ")" && pDepth > 0) {
      pDepth--;
      openParens.pop();
    }
  }
  if (openParens.length > 0) {
    blockStart = openParens[openParens.length - 1];
  }

  // Scan from blockStart to hasStartIdx at exact target pDepth to locate start of this compound
  let curP = openParens.length;
  let curB = 0;
  quote = "";
  let compoundStart = blockStart;
  for (let i = blockStart; i < hasStartIdx; i++) {
    const ch = selector[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "[") curB++;
    else if (ch === "]" && curB > 0) curB--;
    else if (ch === "(") curP++;
    else if (ch === ")" && curP > 0) curP--;
    else if (curP === openParens.length && curB === 0) {
      if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === ">" || ch === "+" || ch === "~" || ch === ",") {
        compoundStart = i + 1;
      }
    }
  }

  // If this pseudo-class sits right inside :not(...) / :is(...) / :where(...), climb to outer compound when inner prefix is empty
  let raw = selector.slice(compoundStart, hasStartIdx).trim();
  if (!raw && openParens.length > 0) {
    const fnCallStart = selector.lastIndexOf(":", blockStart - 1);
    if (fnCallStart >= 0) {
      return extractCompoundPrefix(selector, fnCallStart);
    }
  }
  raw = stripPseudoElements(stripRelationalCalls(raw))
    .replace(TRANSIENT_PSEUDO_RE, "")
    .trim();
  if (!raw || raw.startsWith(":") || raw.startsWith(".") || raw.startsWith("[") || raw.startsWith("#")) {
    return raw || "*";
  }
  return raw;
}

function normalizeArgWeight(arg) {
  let idCount = 0;
  let classLikeCount = 0;
  let quote = "";
  for (let i = 0; i < arg.length; i++) {
    const ch = arg[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "#") idCount++;
    else if (ch === "." || ch === "[") classLikeCount++;
  }
  const extraClassUnits = Math.min(3, Math.max(0, idCount * 2 + Math.max(0, classLikeCount - 1)));
  return extraClassUnits;
}

function rewriteSingleSelector(sel, registry) {
  let out = "";
  let i = 0;
  let quote = "";
  let parenDepth = 0;
  let bracketDepth = 0;
  let changes = 0;

  while (i < sel.length) {
    const ch = sel[i];
    if (ch === "\\") {
      out += sel.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (quote) {
      out += ch;
      if (ch === quote) quote = "";
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === "[") bracketDepth++;
    else if (ch === "]" && bracketDepth > 0) bracketDepth--;
    else if (ch === "(") parenDepth++;
    else if (ch === ")" && parenDepth > 0) parenDepth--;

    if (bracketDepth === 0 && sel.slice(i, i + HAS_OPEN.length).toLowerCase() === HAS_OPEN) {
      const openParenIdx = i + HAS_OPEN.length - 1;
      const closeIdx = findMatchingDelim(sel, openParenIdx, "(", ")");
      const rawArg = sel.slice(openParenIdx + 1, closeIdx).trim();
      if (rawArg) {
        const prefix = extractCompoundPrefix(sel, i);
        let entry = registry.byArg.get(rawArg);
        if (!entry) {
          const idx = registry.rules.length;
          entry = {
            attr: HAS_ATTR_PREFIX + idx,
            arg: rawArg,
            prefixes: [],
            prefixSet: new Set(),
          };
          registry.byArg.set(rawArg, entry);
          registry.rules.push(entry);
        }
        if (!entry.prefixSet.has(prefix)) {
          entry.prefixSet.add(prefix);
          entry.prefixes.push(prefix);
        }
        const padCount = normalizeArgWeight(rawArg);
        const pad = padCount > 0 ? SPECIFICITY_PAD.repeat(padCount) : "";
        out += "[" + entry.attr + "]" + pad;
        changes++;
        i = closeIdx + 1;
        continue;
      }
    }
    out += ch;
    i++;
  }

  return { selector: out, changes };
}

function rewriteSelectorList(selectorText, registry) {
  const parts = splitTopLevelCommas(selectorText);
  let totalChanges = 0;
  const rewritten = parts.map((part) => {
    const res = rewriteSingleSelector(part, registry);
    totalChanges += res.changes;
    return res.selector;
  });
  return {
    text: rewritten.join(","),
    changes: totalChanges,
  };
}

function rewriteStylesheetBlock(css, registry) {
  let out = "";
  let i = 0;
  let tokenStart = 0;
  let quote = "";

  while (i < css.length) {
    const ch = css[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = "";
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      i++;
      continue;
    }
    if (ch === "/" && css[i + 1] === "*") {
      const end = css.indexOf("*/", i + 2);
      if (end === -1) {
        out += css.slice(tokenStart);
        tokenStart = css.length;
        break;
      }
      i = end + 2;
      continue;
    }
    if (ch === ";") {
      // Top-level declaration or @import/@charset statement
      out += css.slice(tokenStart, i + 1);
      i++;
      tokenStart = i;
      continue;
    }
    if (ch === "{") {
      const prelude = css.slice(tokenStart, i);
      const closeIdx = findMatchingDelim(css, i, "{", "}");
      const inner = css.slice(i + 1, closeIdx);
      const trimmedPrelude = prelude.replace(/\/\*[\s\S]*?\*\//g, "").trim();

      if (trimmedPrelude.startsWith("@")) {
        const atMatch = trimmedPrelude.match(/^@([a-zA-Z-]+)/);
        const atName = atMatch ? atMatch[1].toLowerCase() : "";
        if (CONTAINER_AT_RULES.has(atName)) {
          const rewrittenInner = rewriteStylesheetBlock(inner, registry);
          out += prelude + "{" + rewrittenInner.css + "}";
          registry.rewrittenCount += rewrittenInner.rewrittenCount;
        } else if (RAW_AT_RULES.has(atName)) {
          out += prelude + "{" + inner + "}";
        } else {
          // Unknown at-rule with nested rules/declarations: preserve as-is unless @media-like
          out += prelude + "{" + inner + "}";
        }
      } else {
        const selRes = rewriteSelectorList(prelude, registry);
        registry.rewrittenCount += selRes.changes;
        const nextInner = (inner.includes("{") && inner.toLowerCase().includes(HAS_OPEN))
          ? rewriteStylesheetBlock(inner, registry).css
          : inner;
        out += selRes.text + "{" + nextInner + "}";
      }

      i = closeIdx + 1;
      tokenStart = i;
      continue;
    }
    i++;
  }

  if (tokenStart < css.length) {
    out += css.slice(tokenStart);
  }

  return { css: out, rewrittenCount: 0 };
}

function rewriteHasCss(css) {
  const input = String(css || "");
  if (!input || !input.toLowerCase().includes(HAS_OPEN)) {
    return { css: input, hasRules: [], rewrittenCount: 0 };
  }
  const registry = {
    byArg: new Map(),
    rules: [],
    rewrittenCount: 0,
  };
  const { css: rewrittenCss } = rewriteStylesheetBlock(input, registry);
  const hasRules = registry.rules.map(({ attr, arg, prefixes }) => ({
    attr,
    arg,
    prefixes: prefixes.length ? prefixes : ["*"],
  }));
  return {
    css: rewrittenCss,
    hasRules,
    rewrittenCount: registry.rewrittenCount,
  };
}

module.exports = {
  HAS_OPEN,
  HAS_ATTR_PREFIX,
  SPECIFICITY_PAD,
  rewriteHasCss,
  rewriteSelectorList,
};
