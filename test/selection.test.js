'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { md, JSDOM } = require('./helpers');

function page(body) {
  const dom = new JSDOM(`<!doctype html><body>${body}</body>`, { url: 'https://example.com/blog/post' });
  return dom.window;
}

function select(win, startNode, startOffset, endNode, endOffset) {
  const range = win.document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  const sel = win.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

test('returns an empty string when nothing is selected', () => {
  const win = page('<p>Nothing</p>');
  assert.equal(md.selectionToMarkdown(win), '');
});

test('converts a selection across paragraphs with formatting and relative links', () => {
  const win = page('<p id="a">Hello <b>bold</b> world</p><p id="b">See <a href="/docs">docs</a>.</p>');
  const doc = win.document;
  select(win, doc.getElementById('a'), 0, doc.getElementById('b'), 3);
  assert.equal(md.selectionToMarkdown(win), 'Hello **bold** world\n\nSee [docs](https://example.com/docs).');
});

test('a selection inside a code block keeps the fence and language', () => {
  const win = page('<pre><code class="language-sh">npm install\nnpm test</code></pre>');
  const text = win.document.querySelector('code').firstChild;
  select(win, text, 4, text, 20);
  assert.equal(md.selectionToMarkdown(win), '```sh\ninstall\nnpm test\n```');
});

test('a selection across list items keeps the list and bullet option', () => {
  const win = page('<ol><li id="one">First</li><li>Second</li><li id="three">Third</li></ol>');
  const doc = win.document;
  select(win, doc.getElementById('one').firstChild, 0, doc.getElementById('three').firstChild, 5);
  assert.equal(md.selectionToMarkdown(win), '1. First\n2. Second\n3. Third');
});

test('a selection that starts inside a numbered list keeps the original numbers', () => {
  const win = page('<h2>Steps</h2><ol id="list"><li>One</li>\n<li>Two</li>\n<li id="three">Three</li>\n<li id="four">Four</li></ol><p id="after">Done</p>');
  const doc = win.document;
  const text = (id) => doc.getElementById(id).firstChild;
  select(win, text('three'), 0, text('four'), 4);
  assert.equal(md.selectionToMarkdown(win), '3. Three\n4. Four');
  // The selection runs on past the list, so the list itself is only partly inside it.
  select(win, text('three'), 0, text('after'), 4);
  assert.equal(md.selectionToMarkdown(win), '3. Three\n4. Four\n\nDone');
  // Boundaries on the list element itself, as "select node" style selections produce.
  const list = doc.getElementById('list');
  select(win, list, 2, list, 5);
  assert.equal(md.selectionToMarkdown(win), '2. Two\n3. Three');
});

test('a selection inside a nested numbered list keeps the numbers at every level', () => {
  const win = page('<ol start="5"><li>Five</li><li>Six<ol><li>a</li><li id="b">b</li></ol></li><li id="seven">Seven</li></ol>');
  const doc = win.document;
  select(win, doc.getElementById('b').firstChild, 0, doc.getElementById('seven').firstChild, 5);
  assert.equal(md.selectionToMarkdown(win), '6. 2. b\n7. Seven');
});

test('a selection across table rows keeps the table', () => {
  const win = page('<table><tbody><tr id="r1"><td>a</td><td>b</td></tr><tr id="r2"><td>c</td><td>d</td></tr></tbody></table>');
  const doc = win.document;
  select(win, doc.getElementById('r1').firstChild.firstChild, 0, doc.getElementById('r2').lastChild.firstChild, 1);
  assert.equal(md.selectionToMarkdown(win), '| a | b |\n| --- | --- |\n| c | d |');
});

test('text fields return their raw selected text', () => {
  const win = page('<textarea id="t">keep **this** raw</textarea>');
  const ta = win.document.getElementById('t');
  ta.focus();
  ta.setSelectionRange(5, 13);
  assert.equal(md.selectionToMarkdown(win), '**this**');
});

test('findImage and findLink look up alt text and link text', () => {
  const win = page('<img src="/a.png" alt="Alpha" title="T"><a href="/next" title="Go">Next <b>page</b></a><a href="/logo"><img src="/l.png" alt="Logo"></a>');
  const doc = win.document;
  assert.deepEqual(md.findImage(doc, 'https://example.com/a.png'), { alt: 'Alpha', title: 'T' });
  assert.equal(md.findImage(doc, 'https://example.com/missing.png'), null);
  assert.deepEqual(md.findLink(doc, 'https://example.com/next'), { text: 'Next page', title: 'Go' });
  assert.deepEqual(md.findLink(doc, 'https://example.com/logo'), { text: 'Logo', title: '' });
});
