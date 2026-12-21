# Copy as Markdown: Chrome extension to copy links, selections and tables as Markdown

Copy as Markdown is a free, open-source Chrome extension for developers and writers that copies the page link, any selection, a link, an image or every open tab as clean Markdown, from the right-click menu, the toolbar popup or a keyboard shortcut. Built by [Muhammad Asim Saleem](https://www.asimsaleem.dev). Works in Chrome, Edge and Brave.

**Install:** `git clone https://github.com/asimcreative/copy-as-markdown-extension.git`, then load the `extension` folder unpacked ([steps below](#install)). It is not on the Chrome Web Store yet.

[![CI](https://github.com/asimcreative/copy-as-markdown-extension/actions/workflows/ci.yml/badge.svg)](https://github.com/asimcreative/copy-as-markdown-extension/actions/workflows/ci.yml)
![Manifest V3](https://img.shields.io/badge/manifest-v3-00a67d)
![License: MIT](https://img.shields.io/badge/license-MIT-00a67d)
![No tracking](https://img.shields.io/badge/tracking-none-00a67d)

Writing docs, issues, notes or README files? Stop rebuilding links by hand. Select part of a page and get real Markdown back: headings, nested lists, links, bold and italic, inline code, fenced code blocks with the language, tables, images and blockquotes.

| Light | Dark |
| --- | --- |
| ![Copy as Markdown popup in light mode with buttons to copy the page link, the selection and all tabs as Markdown](docs/popup-light.png) | ![Copy as Markdown popup in dark mode](docs/popup-dark.png) |

## Features

- **Page link**: `[Page title](https://example.com/page)` in one click or with <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd>.
- **Selection as Markdown** (<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd>): a built-in HTML to Markdown converter handles
  - headings (`#` to `######`), paragraphs and line breaks
  - bold, italic, strikethrough, inline code (with safe backtick fences)
  - fenced code blocks with the language taken from `language-*` / `lang-*` classes
  - ordered and unordered lists, nested lists, task lists (`[x]`)
  - links (relative URLs resolved), images, blockquotes (nested), horizontal rules
  - basic tables as GFM pipe tables (header row, alignment, colspan padding, escaped pipes)
  - selections inside a code block, a list or a table keep their fence, bullets or table layout
  - text fields: the raw selected text is copied as-is
- **Link as Markdown** from the link's right-click menu, using the visible link text.
- **Image as Markdown** from the image's right-click menu: `![alt](src)`, with the alt text read from the page.
- **All tabs in the window** as a Markdown list (<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>K</kbd>), optionally skipping `chrome://` and `edge://` pages.
- **Options**: inline or reference-style links, `-`, `*` or `+` bullets, an optional `Source: [title](url)` line after selections, light/dark/system theme.
- Popup shows what was copied, with a *Copy again* button. A green check on the toolbar icon confirms copies made from the menu or a shortcut.
- Fully keyboard accessible, follows the system light/dark preference.

Shortcuts can be changed at `chrome://extensions/shortcuts` (Edge: `edge://extensions/shortcuts`).

## Install

The extension is not in a store yet. Load it unpacked:

1. Download or clone this repository.
2. Open `chrome://extensions` (Edge: `edge://extensions`, Brave: `brave://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and pick the `extension` folder.
5. Pin **Copy as Markdown** to the toolbar.

Requires Chrome, Edge or Brave 116 or newer.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| `activeTab` | Read the title, address and selection of the tab you are on, only after you click the menu, the popup or press a shortcut. No access to any site in the background. |
| `scripting` | Run the converter in that tab to turn the selected HTML into Markdown, and to read an image's alt text or a link's text. |
| `contextMenus` | Add the *Copy … as Markdown* entries to the right-click menu. |
| `storage` | Save your options (synced with your browser profile) and remember the last copy for the popup during the browser session. |
| `offscreen` | The service worker has no page to copy from, so copies made from the menu or a shortcut go through a tiny hidden page that is closed right after. |
| `clipboardWrite` | Write the Markdown to the clipboard. |
| `tabs` *(optional)* | Only for *Copy all tabs*: read the titles and addresses of the tabs in the current window. It is requested the first time you use that feature and can be removed on the options page. |

There are no host permissions, no content scripts that run on every page, no remote code and no network requests.

## Privacy

Everything happens on your device. Nothing you copy is stored beyond the current browser session, and nothing is ever sent anywhere. See [PRIVACY.md](PRIVACY.md).

## FAQ

### How do I copy a web page selection as Markdown in Chrome?

Select part of the page and press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd>, or right-click and choose the *Copy … as Markdown* entry. Headings, lists, links, code blocks and tables are converted to Markdown and put on the clipboard.

### What data does the extension read, and does it send anything?

It reads the title, address and selection of the current tab only when you use the menu, the popup or a shortcut, and the tab titles and addresses of the window only for *Copy all tabs* (optional `tabs` permission). Nothing is sent anywhere, there are no network requests, and the last copy is kept only for the current browser session.

### How do I install it from GitHub?

It is not on the Chrome Web Store yet. Clone or download this repository, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the `extension` folder. Full steps are in [Install](#install).

### What are the keyboard shortcuts?

<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd> copies the page link, <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> copies the selection and <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>K</kbd> copies all tabs in the window. Change them at `chrome://extensions/shortcuts`.

### Which browsers are supported?

Chrome, Edge and Brave 116 or newer (Manifest V3). There is no Firefox build yet; it is on the roadmap.

### Does it convert tables to Markdown?

Yes. Basic HTML tables become GitHub Flavored Markdown pipe tables, with the header row, column alignment, colspan padding and escaped pipes.

## Development

Requires Node.js 22 or newer.

```bash
npm install
npm test        # unit tests (node:test + jsdom) for the converter, formatters, selection and options
npm run smoke   # loads the extension in Chromium with Playwright and drives the popup, worker and options
npm run zip     # packs extension/ into dist/copy-as-markdown-extension-1.0.1.zip
npm run icons   # re-renders the PNG icons from assets/icon.svg
```

The smoke test uses Playwright's Chromium (`npx playwright install chromium`) or any Chromium set with `CHROMIUM_PATH`. Branded Chrome no longer loads unpacked extensions from the command line. `SMOKE_SCREENSHOTS=.smoke npm run smoke` also saves screenshots.

### Project layout

```
extension/
  manifest.json
  background.js          context menu, shortcuts, clipboard via the offscreen page
  lib/markdown.js        HTML to Markdown converter, link/image/tab-list formatters, selection capture
  lib/actions.js         builds the Markdown for each action (shared by worker and popup)
  lib/options.js         option defaults and validation
  popup/                 toolbar popup
  options/               options page
  offscreen/             hidden page that writes to the clipboard
  ui/                    shared theme script and styles
scripts/                 icon build, zip packer, smoke test
test/                    unit tests and the smoke-test fixture
```

## Roadmap

- Copy as HTML or plain text alongside Markdown
- Custom link templates (for example `<a href="{url}">{title}</a>` or Org-mode)
- Option for `_` or `*` emphasis and setext headings
- Copy the selected tabs only (highlighted tabs)
- Firefox build

## License

[MIT](LICENSE) © 2026 Muhammad Asim Saleem

Developed by [Asim Saleem](https://www.asimsaleem.dev).
