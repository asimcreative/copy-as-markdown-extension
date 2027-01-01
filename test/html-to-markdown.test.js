'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { convert, md, JSDOM } = require('./helpers');

test('headings use ATX style for all six levels', () => {
  assert.equal(convert('<h1>One</h1><h2>Two</h2><h6>Six <em>deep</em></h6>'), '# One\n\n## Two\n\n###### Six *deep*');
});

test('headings ending in a run of # keep it instead of losing it as a closing sequence', () => {
  assert.equal(convert('<h2>Learn C #</h2>'), '## Learn C \\#');
  assert.equal(convert('<h3>Issue ##</h3>'), '### Issue \\##');
  assert.equal(convert('<h1>#</h1>'), '# \\#');
  // "#" inside a word or followed by text is not a closing sequence.
  assert.equal(convert('<h2>C# and F#</h2>'), '## C# and F#');
  assert.equal(convert('<h2>Item #5</h2>'), '## Item #5');
});

test('paragraphs are separated by a blank line and whitespace collapses', () => {
  assert.equal(convert('<p>  Hello\n   world  </p>\n<p>Second</p>'), 'Hello world\n\nSecond');
});

test('bold, italic, strikethrough and nested emphasis', () => {
  assert.equal(convert('<p><strong>bold</strong>, <b>also</b>, <em>it</em>, <i>i</i>, <del>gone</del></p>'), '**bold**, **also**, *it*, *i*, ~~gone~~');
  assert.equal(convert('<p><b>a <b>b</b> <i>c</i></b></p>'), '**a b *c***');
});

test('spaces inside emphasis move outside the markers', () => {
  assert.equal(convert('<p>Say<strong> hi </strong>now</p>'), 'Say **hi** now');
  assert.equal(convert('<p>empty<em> </em>tag</p>'), 'empty tag');
});

test('line breaks become hard breaks', () => {
  assert.equal(convert('<p>one<br>two<br/>three</p>'), 'one  \ntwo  \nthree');
});

test('links: inline with title, relative URLs resolved, autolinks, javascript dropped', () => {
  assert.equal(convert('<p><a href="https://a.dev/" title="Home">A</a></p>'), '[A](https://a.dev/ "Home")');
  assert.equal(convert('<p><a href="../guide/">Guide</a></p>'), '[Guide](https://example.com/guide/)');
  assert.equal(convert('<p><a href="https://x.dev/">https://x.dev/</a></p>'), '<https://x.dev/>');
  assert.equal(convert('<p><a href="javascript:void(0)">Click</a></p>'), 'Click');
  assert.equal(convert('<p><a href="/a b(1)">x</a></p>'), '[x](https://example.com/a%20b%281%29)');
});

test('reference-style links share numbers for repeated URLs', () => {
  const out = convert('<p><a href="https://a.dev/">A</a> and <a href="https://b.dev/">B</a> and <a href="https://a.dev/">again</a></p>', { linkStyle: 'reference' });
  assert.equal(out, '[A][1] and [B][2] and [again][1]\n\n[1]: https://a.dev/\n[2]: https://b.dev/');
});

test('images with alt and title, linked images, data URIs keep only alt text', () => {
  assert.equal(convert('<p><img src="/logo.png" alt="Logo [v2]" title="Brand"></p>'), '![Logo \\[v2\\]](https://example.com/logo.png "Brand")');
  assert.equal(convert('<a href="/"><img src="a.png" alt="A"></a>'), '[![A](https://example.com/docs/a.png)](https://example.com/)');
  assert.equal(convert('<p><img src="data:image/png;base64,AAAA" alt="Tiny"></p>'), 'Tiny');
});

test('inline code picks a fence longer than any backtick run', () => {
  assert.equal(convert('<p>Run <code>npm test</code></p>'), 'Run `npm test`');
  assert.equal(convert('<p><code>a ` b</code></p>'), '``a ` b``');
  assert.equal(convert('<p><code>`tick`</code></p>'), '`` `tick` ``');
  assert.equal(convert('<p>Press <kbd>Ctrl</kbd></p>'), 'Press `Ctrl`');
});

test('pre blocks become fenced code with the language from the class name', () => {
  const html = '<pre><code class="language-js">const a = 1;\n\nif (a) {\n  log(`x`);\n}\n</code></pre>';
  assert.equal(convert(html), '```js\nconst a = 1;\n\nif (a) {\n  log(`x`);\n}\n```');
  assert.equal(convert('<pre>has ``` inside</pre>'), '````\nhas ``` inside\n````');
  assert.equal(convert('<pre class="lang-php">echo 1;</pre>'), '```php\necho 1;\n```');
});

test('unordered lists use the chosen bullet and nest with indentation', () => {
  const html = '<ul><li>One</li><li>Two<ul><li>Two A</li><li>Two B</li></ul></li><li>Three</li></ul>';
  assert.equal(convert(html), '- One\n- Two\n  - Two A\n  - Two B\n- Three');
  assert.equal(convert(html, { bullet: '*' }), '* One\n* Two\n  * Two A\n  * Two B\n* Three');
});

test('ordered lists keep the start number and indent under the marker', () => {
  assert.equal(convert('<ol start="9"><li>Nine</li><li>Ten<ol><li>Sub</li></ol></li></ol>'), '9. Nine\n10. Ten\n    1. Sub');
});

test('ordered lists follow the value attribute of an item', () => {
  assert.equal(convert('<ol><li value="4">Four</li><li>Five</li></ol>'), '4. Four\n5. Five');
  assert.equal(convert('<ol><li value="x">One</li><li>Two</li></ol>'), '1. One\n2. Two');
});

test('list items with paragraphs make a loose list', () => {
  assert.equal(convert('<ul><li><p>First</p><p>More</p></li><li><p>Second</p></li></ul>'), '- First\n\n  More\n\n- Second');
});

test('task list checkboxes', () => {
  assert.equal(convert('<ul><li><input type="checkbox" checked> Done</li><li><input type="checkbox"> Todo</li></ul>'), '- [x] Done\n- [ ] Todo');
});

test('blockquotes prefix every line, including nested quotes', () => {
  assert.equal(convert('<blockquote><p>Quote</p><p>Two</p></blockquote>'), '> Quote\n>\n> Two');
  assert.equal(convert('<blockquote>Outer<blockquote>Inner</blockquote></blockquote>'), '> Outer\n>\n> > Inner');
});

test('horizontal rules', () => {
  assert.equal(convert('<p>a</p><hr><p>b</p>'), 'a\n\n---\n\nb');
});

test('text that looks like Markdown is escaped', () => {
  assert.equal(convert('<p>2*3*4 and [x] and `y`</p>'), '2\\*3\\*4 and \\[x\\] and \\`y\\`');
  assert.equal(convert('<p>snake_case stays, _this_ does not</p>'), 'snake_case stays, \\_this\\_ does not');
  assert.equal(convert('<p># not a heading</p>'), '\\# not a heading');
  assert.equal(convert('<p>1. not a list</p>'), '1\\. not a list');
  assert.equal(convert('<p>- dash</p>'), '\\- dash');
  assert.equal(convert('<p>a &lt;div&gt; tag</p>'), 'a \\<div> tag');
});

test('character references shown as text stay text', () => {
  assert.equal(convert('<p>Write &amp;nbsp; or &amp;#169; or &amp;#x2F;</p>'), 'Write \\&nbsp; or \\&#169; or \\&#x2F;');
  assert.equal(md.linkMarkdown('The &copy; entity', 'https://example.com/?a=1&b=2'), '[The \\&copy; entity](https://example.com/?a=1&b=2)');
  // A lone "&" cannot start a reference and is left alone.
  assert.equal(convert('<p>Q&amp;A, R &amp; D; &amp;#; done</p>'), 'Q&A, R & D; &#; done');
});

test('scripts, styles and hidden elements are skipped', () => {
  assert.equal(convert('<p>Keep</p><script>x()</script><style>p{}</style><p hidden>secret</p><noscript>n</noscript>'), 'Keep');
});

test('mixed inline text and blocks inside a div', () => {
  assert.equal(convert('<div>Intro <b>text</b><p>Para</p>tail</div>'), 'Intro **text**\n\nPara\n\ntail');
});

test('accepts HTML strings, fragments and documents', () => {
  const dom = new JSDOM('<!doctype html><title>T</title><body><h2>Doc</h2></body>');
  assert.equal(md.htmlToMarkdown(dom.window.document), '## Doc');
  assert.equal(md.htmlToMarkdown('<p><b>x</b></p>', { document: dom.window.document }), '**x**');
  const frag = dom.window.document.createDocumentFragment();
  frag.appendChild(dom.window.document.createTextNode('plain'));
  assert.equal(md.htmlToMarkdown(frag), 'plain');
});

test('aria-hidden decorations such as heading anchors are skipped', () => {
  assert.equal(convert('<h2><a href="#intro" aria-hidden="true">#</a>Intro</h2><p>Text<span aria-hidden="true">*</span></p>'), '## Intro\n\nText');
});

test('code language from GitHub highlight wrappers', () => {
  assert.equal(convert('<div class="highlight highlight-source-python notranslate"><pre>print(1)</pre></div>'), '```python\nprint(1)\n```');
});
