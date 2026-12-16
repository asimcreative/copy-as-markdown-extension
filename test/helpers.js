'use strict';

const { JSDOM } = require('jsdom');
const md = require('../extension/lib/markdown.js');

/** Parses an HTML snippet with jsdom and converts it to Markdown. */
function convert(html, options = {}) {
  const dom = new JSDOM(`<!doctype html><body>${html}</body>`, { url: 'https://example.com/docs/page.html' });
  return md.htmlToMarkdown(dom.window.document.body, { baseUrl: 'https://example.com/docs/page.html', ...options });
}

module.exports = { convert, md, JSDOM };
