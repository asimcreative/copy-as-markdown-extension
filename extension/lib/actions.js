/*
 * Builds the Markdown for each copy action. Shared by the service worker
 * (context menu and keyboard shortcuts) and the popup, which both rely on
 * the temporary activeTab grant a user click or shortcut gives.
 */
(function (root) {
  'use strict';

  const MD = root.CopyAsMarkdown;
  const TABS_PERMISSION = { permissions: ['tabs'] };

  class ActionError extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  }

  function targetFor(tabId, frameId) {
    const target = { tabId };
    if (Number.isInteger(frameId) && frameId > 0) target.frameIds = [frameId];
    return target;
  }

  /** Injects the Markdown library into a tab, then runs fn there with args. */
  async function runInPage(tabId, frameId, fn, args) {
    const target = targetFor(tabId, frameId);
    await chrome.scripting.executeScript({ target, files: ['lib/markdown.js'] });
    const [result] = await chrome.scripting.executeScript({ target, func: fn, args: args || [] });
    return result ? result.result : undefined;
  }

  function pageLink(tab, options) {
    if (!tab || !tab.url) throw new ActionError('no-url', 'This tab has no address to copy.');
    return MD.linkMarkdown(tab.title, tab.url, options);
  }

  /** Markdown for the selection; falls back to plain text when the page can't be scripted. */
  async function selection(tab, options, frameId, fallbackText) {
    let markdown = '';
    try {
      markdown = await runInPage(tab.id, frameId, (opts) => self.CopyAsMarkdown.selectionToMarkdown(window, opts), [options]);
    } catch (e) {
      // Browser pages, the web store and some PDFs can't be scripted.
      if (!fallbackText) throw new ActionError('restricted', 'This page does not allow extensions to read the selection.');
    }
    markdown = markdown || fallbackText || '';
    if (!markdown.trim()) throw new ActionError('no-selection', 'Select some text on the page first.');
    return options.includeSource ? MD.withSource(markdown, tab.title, tab.url) : markdown;
  }

  async function image(tab, info) {
    let meta = null;
    try {
      meta = await runInPage(tab.id, info.frameId, (src) => self.CopyAsMarkdown.findImage(document, src), [info.srcUrl]);
    } catch (e) {
      /* no alt text available; copy the image URL alone */
    }
    return MD.imageMarkdown(meta ? meta.alt : '', info.srcUrl, meta ? meta.title : '');
  }

  async function link(tab, info, options) {
    let meta = null;
    try {
      meta = await runInPage(tab.id, info.frameId, (href) => self.CopyAsMarkdown.findLink(document, href), [info.linkUrl]);
    } catch (e) {
      /* fall back to the selected text or the URL */
    }
    const text = (meta && meta.text) || info.selectionText || info.linkUrl;
    return MD.linkMarkdown(text, info.linkUrl, options);
  }

  function hasTabsPermission() {
    return chrome.permissions.contains(TABS_PERMISSION);
  }

  /** Asks for the optional "tabs" permission. Must run inside a user gesture. */
  async function requestTabsPermission() {
    try {
      return await chrome.permissions.request(TABS_PERMISSION);
    } catch (e) {
      return hasTabsPermission();
    }
  }

  async function allTabs(windowId, options) {
    if (!(await hasTabsPermission())) {
      throw new ActionError('needs-tabs', 'Allow access to tab titles and addresses to copy all tabs.');
    }
    const tabs = await chrome.tabs.query({ windowId });
    const markdown = MD.tabListMarkdown(tabs, Object.assign({}, options, { skipInternal: options.skipInternalTabs }));
    if (!markdown) throw new ActionError('no-tabs', 'No tabs with a web address in this window.');
    return markdown;
  }

  root.CopyAsMarkdownActions = {
    ActionError,
    pageLink,
    selection,
    image,
    link,
    allTabs,
    hasTabsPermission,
    requestTabsPermission
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
