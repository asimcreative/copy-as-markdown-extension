'use strict';

// Service worker: context menu entries, keyboard shortcuts and clipboard
// writes for copies made outside the popup.

importScripts('lib/markdown.js', 'lib/options.js', 'lib/actions.js');

const Actions = self.CopyAsMarkdownActions;
const { loadOptions } = self.CopyAsMarkdownOptions;

const MENU = {
  page: 'copy-page-link',
  selection: 'copy-selection',
  link: 'copy-link',
  image: 'copy-image',
  tabs: 'copy-all-tabs'
};

function createMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU.page, title: 'Copy page link as Markdown', contexts: ['page', 'frame', 'action'] });
    chrome.contextMenus.create({ id: MENU.selection, title: 'Copy selection as Markdown', contexts: ['selection'] });
    chrome.contextMenus.create({ id: MENU.link, title: 'Copy link as Markdown', contexts: ['link'] });
    chrome.contextMenus.create({ id: MENU.image, title: 'Copy image as Markdown', contexts: ['image'] });
    chrome.contextMenus.create({ id: MENU.tabs, title: 'Copy all tabs as Markdown list', contexts: ['page', 'action'] });
  });
}

chrome.runtime.onInstalled.addListener(createMenus);

// ---------------------------------------------------------------------------
// Clipboard: service workers have no DOM, so the text is copied from an
// offscreen document. Copies are queued so documents never overlap.
// ---------------------------------------------------------------------------

const OFFSCREEN_URL = 'offscreen/offscreen.html';
let clipboardQueue = Promise.resolve();

async function copyWithOffscreen(text) {
  const existing = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (!existing.length) {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: ['CLIPBOARD'],
      justification: 'Write the Markdown the user asked to copy to the clipboard.'
    });
  }
  try {
    const reply = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'copy', text });
    if (!reply || !reply.ok) throw new Error((reply && reply.error) || 'The clipboard did not accept the text.');
  } finally {
    await chrome.offscreen.closeDocument().catch(() => {});
  }
}

function writeClipboard(text) {
  const job = clipboardQueue.then(() => copyWithOffscreen(text));
  clipboardQueue = job.catch(() => {});
  return job;
}

// ---------------------------------------------------------------------------
// Feedback: a short badge on the toolbar icon, plus the last copy kept in
// session storage so the popup can show it.
// ---------------------------------------------------------------------------

async function flash(tabId, ok, message) {
  const details = Number.isInteger(tabId) && tabId >= 0 ? { tabId } : {};
  try {
    await chrome.action.setBadgeBackgroundColor({ ...details, color: ok ? '#00a67d' : '#d93025' });
    await chrome.action.setBadgeText({ ...details, text: ok ? '✓' : '!' });
    if (!ok && message) await chrome.action.setTitle({ ...details, title: `Copy as Markdown: ${message}` });
    setTimeout(() => {
      chrome.action.setBadgeText({ ...details, text: '' }).catch(() => {});
      if (!ok) chrome.action.setTitle({ ...details, title: 'Copy as Markdown' }).catch(() => {});
    }, ok ? 1500 : 4000);
  } catch (e) {
    /* the tab may have closed */
  }
}

async function run(tab, kind, build) {
  const tabId = tab ? tab.id : undefined;
  try {
    const text = await build();
    await writeClipboard(text);
    await chrome.storage.session.set({ lastCopy: { kind, text, at: Date.now() } });
    await flash(tabId, true);
    return text;
  } catch (error) {
    if (error && error.code === 'needs-tabs') chrome.runtime.openOptionsPage();
    await flash(tabId, false, error && error.message);
    return null;
  }
}

async function copyAllTabs(tab) {
  // Asking first keeps the request inside the click or shortcut gesture.
  await Actions.requestTabsPermission();
  const options = await loadOptions();
  return Actions.allTabs(tab.windowId, options);
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  switch (info.menuItemId) {
    case MENU.page:
      run(tab, 'page', async () => Actions.pageLink(tab, await loadOptions()));
      break;
    case MENU.selection:
      run(tab, 'selection', async () => Actions.selection(tab, await loadOptions(), info.frameId, info.selectionText));
      break;
    case MENU.link:
      run(tab, 'link', async () => Actions.link(tab, info, await loadOptions()));
      break;
    case MENU.image:
      run(tab, 'image', () => Actions.image(tab, info));
      break;
    case MENU.tabs:
      run(tab, 'tabs', () => copyAllTabs(tab));
      break;
  }
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (!tab) return;
  switch (command) {
    case 'copy-page-link':
      run(tab, 'page', async () => Actions.pageLink(tab, await loadOptions()));
      break;
    case 'copy-selection':
      run(tab, 'selection', async () => Actions.selection(tab, await loadOptions()));
      break;
    case 'copy-all-tabs':
      run(tab, 'tabs', () => copyAllTabs(tab));
      break;
  }
});
