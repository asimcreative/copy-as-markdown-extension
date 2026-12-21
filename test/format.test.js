'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { md } = require('./helpers');

test('linkMarkdown builds an inline link and escapes the title', () => {
  assert.equal(md.linkMarkdown('Docs [beta]', 'https://a.dev/x'), '[Docs \\[beta\\]](https://a.dev/x)');
  assert.equal(md.linkMarkdown('  Spaced\n title ', 'https://a.dev/'), '[Spaced title](https://a.dev/)');
});

test('titles that contain tags, emphasis or code marks stay literal in the label', () => {
  // Unescaped, "<dialog>" is raw HTML: GitHub drops it and the link text loses the word.
  assert.equal(
    md.linkMarkdown('<dialog>: The Dialog element', 'https://a.dev/'),
    '[\\<dialog>: The Dialog element](https://a.dev/)'
  );
  assert.equal(md.linkMarkdown('What does __init__ do?', 'https://a.dev/'), '[What does \\_\\_init\\_\\_ do?](https://a.dev/)');
  assert.equal(md.linkMarkdown('Use `rm *.js` and *.css', 'https://a.dev/'), '[Use \\`rm \\*.js\\` and \\*.css](https://a.dev/)');
  assert.equal(md.linkMarkdown('snake_case and a < b', 'https://a.dev/'), '[snake_case and a < b](https://a.dev/)');
  assert.equal(md.imageMarkdown('The <img> tag', 'https://a.dev/c.png'), '![The \\<img> tag](https://a.dev/c.png)');
  assert.equal(md.tabListMarkdown([{ title: 'Array<string>', url: 'https://a.dev/' }]), '- [Array\\<string>](https://a.dev/)');
});

test('linkMarkdown falls back to the URL when the title is empty', () => {
  assert.equal(md.linkMarkdown('', 'https://a.dev/'), '[https://a.dev/](https://a.dev/)');
});

test('linkMarkdown reference style adds a definition', () => {
  assert.equal(md.linkMarkdown('A', 'https://a.dev/', { linkStyle: 'reference' }), '[A][1]\n\n[1]: https://a.dev/');
});

test('URLs with spaces and parentheses are encoded', () => {
  assert.equal(md.linkMarkdown('W', 'https://en.wikipedia.org/wiki/Go_(game) x'), '[W](https://en.wikipedia.org/wiki/Go_%28game%29%20x)');
});

test('imageMarkdown with and without title', () => {
  assert.equal(md.imageMarkdown('A cat', 'https://a.dev/cat.png'), '![A cat](https://a.dev/cat.png)');
  assert.equal(md.imageMarkdown('', 'https://a.dev/c.png', 'Say "hi"'), '![](https://a.dev/c.png "Say \\"hi\\"")');
});

const tabs = [
  { title: 'Home', url: 'https://a.dev/' },
  { title: 'Settings', url: 'chrome://settings/' },
  { title: '', url: 'https://b.dev/page' }
];

test('tabListMarkdown renders one bullet per tab with the chosen bullet', () => {
  assert.equal(
    md.tabListMarkdown(tabs, { bullet: '*' }),
    '* [Home](https://a.dev/)\n* [Settings](chrome://settings/)\n* [https://b.dev/page](https://b.dev/page)'
  );
});

test('tabListMarkdown can skip browser pages', () => {
  assert.equal(md.tabListMarkdown(tabs, { skipInternal: true }), '- [Home](https://a.dev/)\n- [https://b.dev/page](https://b.dev/page)');
});

test('tabListMarkdown reference style numbers every tab', () => {
  assert.equal(
    md.tabListMarkdown(tabs.slice(0, 1).concat(tabs.slice(2)), { linkStyle: 'reference' }),
    '- [Home][1]\n- [https://b.dev/page][2]\n\n[1]: https://a.dev/\n[2]: https://b.dev/page'
  );
  assert.equal(md.tabListMarkdown([], { linkStyle: 'reference' }), '');
});

test('withSource appends a source line', () => {
  assert.equal(md.withSource('> quote', 'Page', 'https://a.dev/'), '> quote\n\nSource: [Page](https://a.dev/)');
  assert.equal(md.withSource('', 'Page', 'https://a.dev/'), '');
});

test('isInternalUrl detects browser and extension pages', () => {
  assert.equal(md.isInternalUrl('chrome://extensions'), true);
  assert.equal(md.isInternalUrl('edge://settings'), true);
  assert.equal(md.isInternalUrl('about:blank'), true);
  assert.equal(md.isInternalUrl('https://chrome.google.com'), false);
});
