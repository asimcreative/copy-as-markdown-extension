'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { convert } = require('./helpers');

test('table with thead and tbody becomes a GFM pipe table', () => {
  const html = `<table>
    <thead><tr><th>Name</th><th align="center">Qty</th><th style="text-align:right">Price</th></tr></thead>
    <tbody><tr><td>Tea</td><td>2</td><td>$4</td></tr><tr><td><b>Cake</b></td><td>1</td><td>$9</td></tr></tbody>
  </table>`;
  assert.equal(convert(html), '| Name | Qty | Price |\n| --- | :---: | ---: |\n| Tea | 2 | $4 |\n| **Cake** | 1 | $9 |');
});

test('first row acts as the header when there is no thead', () => {
  assert.equal(convert('<table><tr><td>a</td><td>b</td></tr><tr><td>1</td><td>2</td></tr></table>'), '| a | b |\n| --- | --- |\n| 1 | 2 |');
});

test('pipes are escaped, ragged rows padded and colspan respected', () => {
  const html = '<table><tr><th>A</th><th>B</th><th>C</th></tr><tr><td colspan="2">a|b</td><td>c</td></tr><tr><td>x</td></tr></table>';
  assert.equal(convert(html), '| A | B | C |\n| --- | --- | --- |\n| a\\|b | | c |\n| x | | |');
});

test('cells with paragraphs and line breaks stay on one row', () => {
  const html = '<table><tr><th>K</th><th>V</th></tr><tr><td><p>one</p><p>two</p></td><td>a<br>b</td></tr></table>';
  assert.equal(convert(html), '| K | V |\n| --- | --- |\n| one two | a b |');
});

test('caption is kept as a bold line above the table', () => {
  assert.equal(convert('<table><caption>Prices</caption><tr><th>a</th><th>b</th></tr></table>'), '**Prices**\n\n| a | b |\n| --- | --- |');
});

test('single-column layout tables fall back to plain blocks', () => {
  assert.equal(convert('<table><tr><td><h2>Title</h2></td></tr><tr><td>Body text</td></tr></table>'), '## Title\n\nBody text');
});

test('links and code inside cells', () => {
  const html = '<table><tr><th>Cmd</th><th>Docs</th></tr><tr><td><code>a | b</code></td><td><a href="/x">x</a></td></tr></table>';
  assert.equal(convert(html), '| Cmd | Docs |\n| --- | --- |\n| `a \\| b` | [x](https://example.com/x) |');
});
