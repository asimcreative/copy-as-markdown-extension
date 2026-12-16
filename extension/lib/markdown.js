/*
 * Markdown helpers shared by the service worker, the popup and the page.
 *
 * htmlToMarkdown() walks DOM nodes instead of parsing HTML strings, so the
 * same code runs inside the page (injected with chrome.scripting), in
 * extension pages and in Node tests through jsdom. It has no dependencies.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CopyAsMarkdown = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ELEMENT_NODE = 1;
  const TEXT_NODE = 3;
  const DOCUMENT_NODE = 9;

  const BLOCK_TAGS = new Set([
    'address', 'article', 'aside', 'blockquote', 'center', 'details', 'dialog', 'dd', 'div', 'dl',
    'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'header', 'hgroup', 'hr', 'li', 'main', 'menu', 'nav', 'ol', 'p', 'pre', 'section', 'summary',
    'table', 'ul'
  ]);

  // Elements whose content never belongs in the copied Markdown.
  const SKIP_TAGS = new Set([
    'script', 'style', 'noscript', 'template', 'head', 'title', 'meta', 'link', 'iframe', 'object',
    'embed', 'svg', 'math', 'canvas', 'video', 'audio', 'button', 'select', 'textarea', 'option'
  ]);

  const DEFAULTS = {
    bullet: '-',
    linkStyle: 'inline',
    baseUrl: ''
  };

  function tagOf(node) {
    return node && node.nodeType === ELEMENT_NODE ? String(node.localName || node.nodeName).toLowerCase() : '';
  }

  function isBlock(node) {
    return BLOCK_TAGS.has(tagOf(node));
  }

  function isWordChar(ch) {
    return !!ch && /[\p{L}\p{N}]/u.test(ch);
  }

  /** Escapes characters that would otherwise start Markdown syntax. */
  function escapeText(text) {
    return String(text)
      .replace(/\\/g, '\\\\')
      .replace(/[*`[\]]/g, '\\$&')
      .replace(/<(?=[A-Za-z/!?])/g, '\\<')
      .replace(/_/g, (m, i, s) => (isWordChar(s[i - 1]) && isWordChar(s[i + 1]) ? '_' : '\\_'));
  }

  /** Escapes text at the start of a line that would turn into a heading, quote or list. */
  function escapeLineStart(line) {
    return line
      .replace(/^(\s*)([#>+-])(?=\s|$)/, '$1\\$2')
      .replace(/^(\s*)(\d+)([.)])(?=\s|$)/, '$1$2\\$3')
      .replace(/^(\s*)(=+)\s*$/, '$1\\$2');
  }

  function collapse(text) {
    return String(text).replace(/\s+/g, ' ');
  }

  /** Text for the [label] part of a link or image. */
  function escapeLinkText(text) {
    return collapse(text).trim().replace(/[\\[\]]/g, '\\$&');
  }

  /** Makes a URL safe for the (destination) part of a link. */
  function formatDestination(url) {
    return String(url)
      .trim()
      .replace(/ /g, '%20')
      .replace(/\(/g, '%28')
      .replace(/\)/g, '%29')
      .replace(/</g, '%3C')
      .replace(/>/g, '%3E');
  }

  function formatTitle(title) {
    const clean = collapse(title || '').trim();
    return clean ? ` "${clean.replace(/["\\]/g, '\\$&')}"` : '';
  }

  function resolveUrl(raw, base) {
    const value = String(raw || '').trim();
    if (!value || /^javascript:/i.test(value)) return '';
    if (!base) return value;
    try {
      return new URL(value, base).href;
    } catch (e) {
      return value;
    }
  }

  /** Wraps inline content in a marker, keeping surrounding spaces outside it. */
  function wrap(content, marker) {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(content);
    if (!m[2]) return content;
    return m[1] + marker + m[2] + marker + m[3];
  }

  function codeSpan(text) {
    const value = collapse(text);
    if (!value.trim()) return '';
    const longest = (value.match(/`+/g) || []).reduce((max, run) => Math.max(max, run.length), 0);
    const fence = '`'.repeat(longest + 1);
    const pad = value.startsWith('`') || value.endsWith('`') ? ' ' : '';
    return fence + pad + value + pad + fence;
  }

  function withFlag(ctx, flag, fn) {
    const previous = ctx[flag];
    ctx[flag] = true;
    try {
      return fn();
    } finally {
      ctx[flag] = previous;
    }
  }

  function inlineChildren(node, ctx) {
    let out = '';
    for (const child of node.childNodes) out += renderInline(child, ctx);
    return out;
  }

  /** Turns collected inline Markdown into a finished paragraph. */
  function finishInline(text) {
    const lines = text
      .replace(/ {2,}/g, ' ')
      .replace(/[ \t]*\n[ \t]*/g, '\n')
      .trim()
      .split('\n');
    return lines.map(escapeLineStart).join('  \n');
  }

  function renderLink(el, ctx) {
    const href = resolveUrl(el.getAttribute('href'), ctx.opts.baseUrl);
    const content = inlineChildren(el, ctx);
    if (!href) return content;
    if (!content.trim()) return '';
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(content);
    const label = m[2].replace(/\n/g, ' ');
    const plain = collapse(el.textContent).trim();
    if (plain === href && !el.querySelector('img') && /^[a-z][a-z0-9+.-]*:/i.test(href)) {
      return m[1] + '<' + href + '>' + m[3];
    }
    const title = el.getAttribute('title');
    if (ctx.opts.linkStyle === 'reference') {
      return m[1] + '[' + label + '][' + addReference(ctx, href, title) + ']' + m[3];
    }
    return m[1] + '[' + label + '](' + formatDestination(href) + formatTitle(title) + ')' + m[3];
  }

  function addReference(ctx, url, title) {
    const key = url + '\u0000' + (title || '');
    if (!ctx.refMap.has(key)) {
      ctx.refs.push({ url, title: title || '' });
      ctx.refMap.set(key, ctx.refs.length);
    }
    return ctx.refMap.get(key);
  }

  function renderImage(el, ctx) {
    const src = resolveUrl(el.getAttribute('src') || el.getAttribute('data-src'), ctx.opts.baseUrl);
    const alt = el.getAttribute('alt') || '';
    if (!src) return '';
    // Inline data: images can be megabytes long; keep only their alt text.
    if (/^data:/i.test(src)) return alt ? escapeText(collapse(alt).trim()) : '';
    return '![' + escapeLinkText(alt) + '](' + formatDestination(src) + formatTitle(el.getAttribute('title')) + ')';
  }

  function renderInline(node, ctx) {
    if (node.nodeType === TEXT_NODE) return escapeText(collapse(node.nodeValue));
    if (node.nodeType !== ELEMENT_NODE) return '';
    const tag = tagOf(node);
    if (SKIP_TAGS.has(tag) || node.hasAttribute('hidden')) return '';
    switch (tag) {
      case 'br':
        return '\n';
      case 'strong':
      case 'b':
        if (ctx.strong) return inlineChildren(node, ctx);
        return withFlag(ctx, 'strong', () => wrap(inlineChildren(node, ctx), '**'));
      case 'em':
      case 'i':
      case 'cite':
      case 'dfn':
        if (ctx.em) return inlineChildren(node, ctx);
        return withFlag(ctx, 'em', () => wrap(inlineChildren(node, ctx), '*'));
      case 'del':
      case 's':
      case 'strike':
        return wrap(inlineChildren(node, ctx), '~~');
      case 'code':
      case 'kbd':
      case 'samp':
      case 'tt':
      case 'pre':
        return codeSpan(node.textContent);
      case 'a':
        return renderLink(node, ctx);
      case 'img':
        return renderImage(node, ctx);
      case 'input':
        if (String(node.getAttribute('type')).toLowerCase() === 'checkbox') {
          return node.hasAttribute('checked') || node.checked ? '[x] ' : '[ ] ';
        }
        return '';
      default:
        if (isBlock(node)) return ' ' + inlineChildren(node, ctx) + ' ';
        return inlineChildren(node, ctx);
    }
  }

  /** Renders the children of a node as a list of Markdown blocks. */
  function blocksOf(parent, ctx) {
    const out = [];
    let inline = '';
    const flush = () => {
      const text = finishInline(inline);
      if (text) out.push({ kind: 'p', text });
      inline = '';
    };
    for (const child of parent.childNodes) {
      if (isBlock(child)) {
        flush();
        for (const block of renderBlock(child, ctx)) if (block.text) out.push(block);
      } else {
        inline += renderInline(child, ctx);
      }
    }
    flush();
    return out;
  }

  function joinBlocks(blocks) {
    return blocks.map((b) => b.text).join('\n\n');
  }

  function renderPre(el) {
    const code = el.querySelector('code');
    const classes = ((code && code.getAttribute('class')) || '') + ' ' + (el.getAttribute('class') || '');
    const lang = (/(?:^|\s)lang(?:uage)?-([\w#+.-]+)/.exec(classes) || [])[1] || '';
    const text = el.textContent.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
    if (!text.trim()) return '';
    const longest = (text.match(/`{3,}/g) || []).reduce((max, run) => Math.max(max, run.length), 0);
    const fence = '`'.repeat(Math.max(3, longest + 1));
    return fence + lang + '\n' + text + '\n' + fence;
  }

  function renderItems(items, ordered, start, ctx) {
    let loose = false;
    const rendered = items.map((li, index) => {
      const marker = ordered ? `${start + index}.` : ctx.opts.bullet;
      const blocks = blocksOf(li, ctx);
      let body = '';
      blocks.forEach((block, i) => {
        if (i === 0) {
          body = block.text;
          return;
        }
        const tight = block.kind === 'list';
        if (!tight) loose = true;
        body += (tight ? '\n' : '\n\n') + block.text;
      });
      const indent = ' '.repeat(marker.length + 1);
      const lines = body.split('\n');
      return [marker + (lines[0] ? ' ' + lines[0] : '')]
        .concat(lines.slice(1).map((line) => (line ? indent + line : '')))
        .join('\n');
    });
    return rendered.join(loose ? '\n\n' : '\n');
  }

  function renderList(el, ctx) {
    const ordered = tagOf(el) === 'ol';
    const parsed = parseInt(el.getAttribute('start'), 10);
    const start = Number.isFinite(parsed) ? parsed : 1;
    const items = [];
    for (const child of el.childNodes) {
      const tag = tagOf(child);
      if (tag === 'li') {
        items.push(child);
      } else if ((tag === 'ul' || tag === 'ol') && items.length) {
        // A list nested directly in a list (invalid but common): attach it to the previous item.
        items[items.length - 1].appendChild(child.cloneNode(true));
      }
    }
    if (!items.length) return '';
    return renderItems(items, ordered, start, ctx);
  }

  function tableRows(table) {
    const sections = { thead: [], body: [], tfoot: [] };
    for (const child of table.children) {
      const tag = tagOf(child);
      if (tag === 'tr') sections.body.push(child);
      else if (tag === 'thead' || tag === 'tbody' || tag === 'tfoot') {
        const bucket = tag === 'tbody' ? 'body' : tag;
        for (const tr of child.children) if (tagOf(tr) === 'tr') sections[bucket].push(tr);
      }
    }
    return sections.thead.concat(sections.body, sections.tfoot);
  }

  function cellText(cell, ctx) {
    return blocksOf(cell, ctx)
      .map((b) => b.text)
      .join(' ')
      .replace(/ {2}\n|\n/g, ' ')
      .replace(/\|/g, '\\|')
      .trim();
  }

  function cellAlign(cell) {
    const value = String(cell.getAttribute('align') || (cell.style && cell.style.textAlign) || '').toLowerCase();
    if (value === 'center') return ':---:';
    if (value === 'right' || value === 'end') return '---:';
    if (value === 'left' || value === 'start') return ':---';
    return '---';
  }

  /** Renders a GFM pipe table. Single-column layout tables fall back to plain blocks. */
  function renderTable(table, ctx) {
    const rows = tableRows(table);
    if (!rows.length) return [];
    const cellsOf = (tr) => Array.from(tr.children).filter((c) => tagOf(c) === 'td' || tagOf(c) === 'th');
    if (rows.every((tr) => cellsOf(tr).length <= 1)) {
      return rows.flatMap((tr) => cellsOf(tr).flatMap((cell) => blocksOf(cell, ctx)));
    }
    const matrix = rows.map((tr) => {
      const out = [];
      for (const cell of cellsOf(tr)) {
        out.push(cellText(cell, ctx));
        const span = Math.min(parseInt(cell.getAttribute('colspan'), 10) || 1, 50);
        for (let i = 1; i < span; i++) out.push('');
      }
      return out;
    });
    const width = Math.max(...matrix.map((r) => r.length));
    const pad = (r) => r.concat(Array(width - r.length).fill(''));
    // GFM needs a header row; without a <thead> the first row plays that part.
    const header = pad(matrix[0]);
    const headCells = cellsOf(rows[0]);
    const aligns = header.map((_, i) => (headCells[i] ? cellAlign(headCells[i]) : '---'));
    const line = (cells) => '|' + cells.map((c) => (c ? ' ' + c + ' ' : ' ')).join('|') + '|';
    const lines = [line(header), '| ' + aligns.join(' | ') + ' |'];
    for (const r of matrix.slice(1)) lines.push(line(pad(r)));
    const blocks = [];
    const caption = table.caption;
    if (caption) {
      const text = finishInline(inlineChildren(caption, ctx));
      if (text) blocks.push({ kind: 'p', text: wrap(text, '**') });
    }
    blocks.push({ kind: 'table', text: lines.join('\n') });
    return blocks;
  }

  function renderBlock(el, ctx) {
    const tag = tagOf(el);
    if (SKIP_TAGS.has(tag) || el.hasAttribute('hidden')) return [];
    switch (tag) {
      case 'h1':
      case 'h2':
      case 'h3':
      case 'h4':
      case 'h5':
      case 'h6': {
        const text = finishInline(inlineChildren(el, ctx)).replace(/ {2}\n/g, ' ');
        return text ? [{ kind: 'h', text: '#'.repeat(Number(tag[1])) + ' ' + text }] : [];
      }
      case 'pre':
        return [{ kind: 'code', text: renderPre(el) }];
      case 'ul':
      case 'ol':
        return [{ kind: 'list', text: renderList(el, ctx) }];
      case 'li':
        return [{ kind: 'list', text: renderItems([el], false, 1, ctx) }];
      case 'blockquote': {
        const inner = joinBlocks(blocksOf(el, ctx));
        const text = inner ? inner.split('\n').map((line) => (line ? '> ' + line : '>')).join('\n') : '';
        return [{ kind: 'quote', text }];
      }
      case 'hr':
        return [{ kind: 'hr', text: '---' }];
      case 'table':
        return renderTable(el, ctx);
      case 'dt':
      case 'summary': {
        const text = finishInline(inlineChildren(el, ctx));
        return text ? [{ kind: 'p', text: wrap(text, '**') }] : [];
      }
      default:
        return blocksOf(el, ctx);
    }
  }

  function rootOf(input, options) {
    if (typeof input === 'string') {
      const doc = options.document || (typeof document !== 'undefined' ? document : null);
      if (!doc) throw new Error('htmlToMarkdown needs a document to parse HTML strings');
      const template = doc.createElement('template');
      template.innerHTML = input;
      return template.content;
    }
    if (input && input.nodeType === DOCUMENT_NODE) return input.body || input.documentElement;
    return input;
  }

  /**
   * Converts a DOM node (element, fragment or document) or an HTML string to Markdown.
   * Options: bullet ('-', '*' or '+'), linkStyle ('inline' or 'reference'), baseUrl
   * (resolves relative links and images) and document (only for HTML strings).
   */
  function htmlToMarkdown(input, options) {
    const opts = Object.assign({}, DEFAULTS, options || {});
    const node = rootOf(input, opts);
    if (!node) return '';
    const ctx = { opts, refs: [], refMap: new Map(), strong: false, em: false };
    const blocks = isBlock(node) ? renderBlock(node, ctx) : blocksOf(node, ctx);
    let markdown = joinBlocks(blocks.filter((b) => b.text));
    if (ctx.refs.length) {
      const defs = ctx.refs.map((ref, i) => `[${i + 1}]: ${formatDestination(ref.url)}${formatTitle(ref.title)}`);
      markdown += (markdown ? '\n\n' : '') + defs.join('\n');
    }
    return markdown;
  }

  return {
    htmlToMarkdown,
    escapeText,
    escapeLinkText,
    formatDestination
  };
});
