'use client';

import * as React from 'react';
import { useLang } from '@/lib/lang';
import APP_DICT from '@/data/app-dict.json';
import APP_TEMPLATES from '@/data/app-templates.json';

/**
 * Page-copy translation.
 *
 * The live site translates app-page copy, not just the shell: with
 * `wangpai.lang=English` the settings page renders “Profile”, the pricing page
 * “Order summary”, the history page “All projects” … while `<meta>` descriptions
 * and real asset prompts stay Chinese (interface copy is translated, user data is
 * not). See recon/PROGRESS notes and recon/captures/en_*.html.
 *
 * The page components here are converted from the captured DOM, so the copy is
 * Chinese literals inside the markup. Rather than hand-rewriting twenty pages,
 * this walks the page content under `<main class="app-shell-main">` and swaps
 * text/attributes using the site's own dictionary, extracted from its chunks
 * (`recon/extract_app_dict.py` → data/app-dict.json, 1046 zh→en pairs, of which
 * 233 were confirmed verbatim in the live English captures).
 *
 * Originals are remembered so switching back to 中文 restores the markup exactly.
 */

const DICT = APP_DICT as Record<string, string>;
const ATTRS = ['placeholder', 'title', 'aria-label', 'data-placeholder', 'alt'] as const;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CANVAS']);
// the shell has its own, key-based translation; don't touch it
const SKIP_SELECTOR = '.AdminContactDock_dock__UetVN, [data-i18n-skip]';
/** A slot in templated copy: `${expr}` (site-side interpolation) or `{rate}`. */
const SLOT_RE = /\$\{[^}]*\}|\{[a-zA-Z_][^}]*\}/g;

/**
 * Templated copy (e.g. `你按 ${e} 分批到账` → `you earn ${e} …`). The site writes
 * these as `key: e => `…${e}…``, so the plain extractor skipped them and the
 * referral page kept whole Chinese sentences in English mode.
 * `recon/extract_app_templates.py` → data/app-templates.json (45 pairs).
 */
const TEMPLATES = Object.entries(APP_TEMPLATES as Record<string, string>)
  .map(([zh, en]) => {
    // both `${expr}` (interpolated at build time by the site's render) and
    // `{rate}` (a slot the copy itself carries) are unknown values here
    const parts = zh.split(SLOT_RE);
    const escaped = parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const literal = zh.replace(SLOT_RE, '');
    const literalCjk = (literal.match(/[\u4e00-\u9fff]/g) ?? []).length;
    const slots = parts.length - 1;
    return { zh, en, literalCjk, slots, re: new RegExp(`^${escaped.join('([\\s\\S]+?)')}$`) };
  })
  // Anchored on the whole node text, so the guard only has to keep out
  // degenerate pairs: a slotless one- or two-character template (`全`, `9天`)
  // could match unrelated copy, while a slotted one such as `${n} 项` needs at
  // least one character of real wording. Longest templates are tried first.
  .filter((t) => (t.slots > 0 ? t.literalCjk >= 1 : t.literalCjk >= 3))
  .sort((a, b) => b.zh.length - a.zh.length);

function translateTemplate(value: string): string | null {
  for (const t of TEMPLATES) {
    const m = value.match(t.re);
    if (!m) continue;
    let i = 0;
    return t.en.replace(SLOT_RE, () => m[++i] ?? '');
  }
  return null;
}

type Snapshot = { node: Text | Element; kind: 'text' | 'attr'; name?: string; original: string };

function translateText(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const hit = DICT[trimmed];
  if (hit) return value.replace(trimmed, hit);
  const tpl = translateTemplate(trimmed);
  if (tpl) return value.replace(trimmed, tpl);
  // A node that glues a Chinese label to an already-English value
  // (“邀请人 · Passenger”, “♠ SanHe AI”): translate just the label.
  const seg = translateSegment(trimmed);
  if (seg) return value.replace(trimmed, seg);
  return null;
}

const SEGMENT_SEP = [' · ', ' | ', '：', ' / '];

/** Keys worth substituting inside a mixed node, longest first. */
const WORD_KEYS = Object.keys(DICT)
  .filter((k) => k.length >= 2 && /[\u4e00-\u9fff]/.test(k))
  .sort((a, b) => b.length - a.length);

function _translateWords(trimmed: string): string | null {
  // Real data (asset prompts, project titles) is long; copy is short. Only
  // substitute inside short strings so prompts are never half-translated.
  const cjk = (trimmed.match(/[\u4e00-\u9fff]/g) ?? []).length;
  if (cjk > 12) return null;
  let out = trimmed;
  for (const zh of WORD_KEYS) {
    if (zh.length > out.length) continue;
    if (out.includes(zh)) out = out.split(zh).join(DICT[zh]);
  }
  return out !== trimmed ? out : null;
}

function translateSegment(trimmed: string): string | null {
  for (const sep of SEGMENT_SEP) {
    const at = trimmed.indexOf(sep);
    if (at <= 0) continue;
    const head = trimmed.slice(0, at);
    const tail = trimmed.slice(at + sep.length);
    const headHit = DICT[head] ?? translateTemplate(head);
    const tailHit = DICT[tail] ?? translateTemplate(tail);
    // translate either side that is itself known copy (“剩余 / 总量”)
    if (headHit && tailHit) return headHit + sep + tailHit;
    if (headHit) return headHit + trimmed.slice(at);
    if (tailHit) return head + sep + tailHit;
  }
  // leading decoration then a label: “♠ SanHe AI”
  const m = trimmed.match(/^([^\w\u4e00-\u9fff]{1,3}\s*)(.+)$/);
  if (m) {
    const hit = DICT[m[2]] ?? translateTemplate(m[2]);
    if (hit) return m[1] + hit;
  }
  return null;
}

function translateAttr(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const direct = DICT[trimmed] ?? translateTemplate(trimmed);
  if (direct) return direct;
  // “上下文用量: 剩余 ≈1M / 总量 1M; 已用 ≈0 (0%)” — translate the label and each
  // Chinese fragment inside the composed sentence.
  let out = value;
  let changed = false;
  for (const [zh, en] of Object.entries(DICT)) {
    if (zh.length > 1 && out.includes(zh)) {
      out = out.split(zh).join(en);
      changed = true;
    }
  }
  return changed ? out : null;
}

export function PageI18n() {
  const { lang } = useLang();
  const snapshots = React.useRef<Snapshot[]>([]);

  React.useEffect(() => {
    const root = document.querySelector<HTMLElement>('main.app-shell-main');
    if (!root) return;

    // restore first so a language switch always starts from the captured markup
    for (const s of snapshots.current.reverse()) {
      if (s.kind === 'text') (s.node as Text).nodeValue = s.original;
      else (s.node as Element).setAttribute(s.name as string, s.original);
    }
    snapshots.current = [];

    if (lang !== 'English') return;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(node) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          const el = node as Element;
          if (SKIP_TAGS.has(el.tagName)) return NodeFilter.FILTER_REJECT;
          if (el.matches?.(SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    let node: Node | null = walker.currentNode;
    while (node) {
      if (node.nodeType === Node.TEXT_NODE) {
        const original = node.nodeValue ?? '';
        const next = translateText(original);
        if (next !== null && next !== original) {
          snapshots.current.push({ node: node as Text, kind: 'text', original });
          node.nodeValue = next;
        }
      } else {
        const el = node as Element;
        for (const name of ATTRS) {
          const value = el.getAttribute(name);
          if (!value) continue;
          const hit = translateAttr(value);
          if (hit && hit !== value) {
            snapshots.current.push({ node: el, kind: 'attr', name, original: value });
            el.setAttribute(name, hit);
          }
        }
      }
      node = walker.nextNode();
    }

    // Second pass: some labels are split across sibling nodes
    // (「兑换码」 as 「兑」+「换码」, 「全部」 as 「全」+「部」), so no single node
    // matches. Translate the joined value of a short, single-line group and put
    // the result in the first text node.
    const groups: HTMLElement[] = [];
    for (const el of Array.from(root.querySelectorAll<HTMLElement>('*'))) {
      if (SKIP_TAGS.has(el.tagName) || el.matches(SKIP_SELECTOR)) continue;
      if (el.childElementCount === 0) { groups.push(el); continue; }
      // a short inline run (e.g. 兑<span>换码</span>) — only when nothing inside
      // is a block element and the whole label is brief
      const inline = ['SPAN', 'EM', 'STRONG', 'B', 'I', 'SMALL', 'U'];
      const kids = Array.from(el.childNodes);
      if (kids.every((k) => k.nodeType === Node.TEXT_NODE || (k.nodeType === Node.ELEMENT_NODE && inline.includes((k as Element).tagName)))) {
        groups.push(el);
      }
    }
    for (const el of groups) {
      const joined = (el.textContent ?? '').trim();
      if (!joined || joined.length > 6 || /[\n\r]/.test(joined)) continue;
      // the label may live in descendant spans (the site renders some headings
      // one character per span with a --i animation index)
      const textNodes: Text[] = [];
      const collect = (n: Node) => {
        if (n.nodeType === Node.TEXT_NODE) textNodes.push(n as Text);
        else for (const c of Array.from(n.childNodes)) collect(c);
      };
      collect(el);
      if (textNodes.length < 2) continue;
      const source = textNodes.map((t) => t.nodeValue ?? '').join('');
      const hit = translateText(source);
      if (!hit || hit === source) continue;
      snapshots.current.push({ node: textNodes[0], kind: 'text', original: textNodes[0].nodeValue ?? '' });
      for (const t of textNodes.slice(1)) {
        snapshots.current.push({ node: t, kind: 'text', original: t.nodeValue ?? '' });
        t.nodeValue = '';
      }
      textNodes[0].nodeValue = hit;
    }
  }, [lang]);

  return null;
}
