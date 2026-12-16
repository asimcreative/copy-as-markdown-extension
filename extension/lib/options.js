/*
 * User options, stored with chrome.storage.sync so they follow the profile.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CopyAsMarkdownOptions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_OPTIONS = Object.freeze({
    linkStyle: 'inline', // 'inline' -> [title](url), 'reference' -> [title][1] + [1]: url
    bullet: '-', // '-', '*' or '+'
    includeSource: false, // append "Source: [title](url)" after copied selections
    skipInternalTabs: true // leave chrome://, edge:// and similar pages out of tab lists
  });

  const LINK_STYLES = ['inline', 'reference'];
  const BULLETS = ['-', '*', '+'];

  /** Returns a complete, valid options object from anything read from storage. */
  function normalizeOptions(raw) {
    const input = raw && typeof raw === 'object' ? raw : {};
    return {
      linkStyle: LINK_STYLES.includes(input.linkStyle) ? input.linkStyle : DEFAULT_OPTIONS.linkStyle,
      bullet: BULLETS.includes(input.bullet) ? input.bullet : DEFAULT_OPTIONS.bullet,
      includeSource: typeof input.includeSource === 'boolean' ? input.includeSource : DEFAULT_OPTIONS.includeSource,
      skipInternalTabs:
        typeof input.skipInternalTabs === 'boolean' ? input.skipInternalTabs : DEFAULT_OPTIONS.skipInternalTabs
    };
  }

  /** Reads options from a chrome.storage area (sync by default). */
  async function loadOptions(area) {
    const storage = area || (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync);
    if (!storage) return normalizeOptions({});
    try {
      return normalizeOptions(await storage.get(Object.assign({}, DEFAULT_OPTIONS)));
    } catch (e) {
      return normalizeOptions({});
    }
  }

  async function saveOptions(values, area) {
    const storage = area || chrome.storage.sync;
    const clean = normalizeOptions(values);
    await storage.set(clean);
    return clean;
  }

  return { DEFAULT_OPTIONS, LINK_STYLES, BULLETS, normalizeOptions, loadOptions, saveOptions };
});
