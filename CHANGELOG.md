# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## Unreleased

### Fixed

- Text that looks like an HTML character reference, such as `&nbsp;` or `&#169;` written out on a page, was rendered as the character itself. The `&` is now escaped in copied text and link labels.

## [1.0.1] - 2026-12-21

### Fixed

- A heading whose text ends in a run of `#` (for example "Learn C #") lost those characters when the Markdown was rendered, because ` #` at the end of an ATX heading is read as an optional closing sequence. The run is now escaped (`## Learn C \#`).
- Page titles, tab titles and image alt text that contain tags, `*`, `_` or backticks are now escaped in the link label. Before, copying the link of a page titled `<dialog>: The Dialog element` gave a label where the tag was read as HTML and vanished, and `__init__` turned bold.
- Copying part of a numbered list keeps the numbers shown on the page. Before, selecting steps 3 to 5 gave a list numbered 1 to 3. An item's own number (`<li value="4">`) is respected too.

## [1.0.0] - 2026-12-16

### Added

- Copy the current page link as `[title](url)` from the popup, the right-click menu or <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd>.
- Copy the selection as Markdown (<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd>) with a DOM-based converter for headings, paragraphs, line breaks, emphasis, strikethrough, inline code, fenced code blocks with language, nested and ordered lists, task lists, links, images, blockquotes, horizontal rules and GFM tables.
- Selections inside code blocks, lists and tables keep their container; text fields copy the raw selection.
- Copy a link or an image as Markdown from their right-click menus.
- Copy all tabs in the window as a Markdown list (<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>K</kbd>) behind the optional `tabs` permission.
- Options for inline or reference links, bullet character, a source line after selections and skipping browser pages in tab lists.
- Popup with page preview, shortcut hints, output panel, *Copy again* and a light/dark/system theme.
- Clipboard writes from the service worker through a short-lived offscreen document, with a badge to confirm.
- Unit tests, a Playwright smoke test and a dependency-free `npm run zip`.
