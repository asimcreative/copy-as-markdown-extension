'use strict';

(function () {
  const Actions = window.CopyAsMarkdownActions;
  const { loadOptions } = window.CopyAsMarkdownOptions;
  const Theme = window.CopyAsMarkdownTheme;

  const $ = (id) => document.getElementById(id);
  const LABELS = { page: 'page link', selection: 'selection', tabs: 'all tabs', link: 'link', image: 'image' };

  let tab = null;
  let options = null;

  /** The tab to work on. ?tabId= lets the popup be opened as a page in tests. */
  async function targetTab() {
    const param = new URLSearchParams(location.search).get('tabId');
    if (param) return chrome.tabs.get(Number(param));
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    return active;
  }

  function hostOf(url) {
    try {
      const u = new URL(url);
      return u.host || u.protocol.replace(':', '') + ' page';
    } catch (e) {
      return url || '';
    }
  }

  function setStatus(message, tone) {
    const el = $('status');
    el.textContent = message;
    el.className = 'status' + (tone ? ' ' + tone : '');
  }

  function showOutput(text) {
    $('output').value = text;
    $('copy-again').hidden = !text;
  }

  async function writeClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      // Fallback for when the popup document is not focused.
      const output = $('output');
      output.value = text;
      output.select();
      if (!document.execCommand('copy')) throw new Error('The clipboard is not available here.');
    }
  }

  async function copy(button, kind, build) {
    button.setAttribute('aria-busy', 'true');
    try {
      const text = await build();
      showOutput(text);
      await writeClipboard(text);
      await chrome.storage.session.set({ lastCopy: { kind, text, at: Date.now() } }).catch(() => {});
      const lines = text.split('\n').length;
      setStatus(`Copied ${LABELS[kind]} as Markdown${lines > 1 ? ` (${lines} lines)` : ''}.`, 'ok');
    } catch (error) {
      setStatus(error && error.message ? error.message : 'Something went wrong.', 'error');
    } finally {
      button.removeAttribute('aria-busy');
    }
  }

  async function updateTabsButton() {
    const granted = await Actions.hasTabsPermission();
    let count = 0;
    try {
      count = (await chrome.tabs.query({ windowId: tab.windowId })).length;
    } catch (e) {
      /* window closed */
    }
    $('tab-count').textContent = count ? `(${count})` : '';
    $('tabs-hint').textContent = granted
      ? 'A Markdown list of this window'
      : 'Asks once for access to tab titles and addresses';
  }

  async function showShortcuts() {
    try {
      const commands = await chrome.commands.getAll();
      for (const command of commands) {
        const kbd = document.querySelector(`kbd[data-command="${command.name}"]`);
        if (kbd && command.shortcut) {
          kbd.textContent = command.shortcut;
          kbd.hidden = false;
        }
      }
    } catch (e) {
      /* commands API unavailable */
    }
  }

  async function showLastCopy() {
    try {
      const { lastCopy } = await chrome.storage.session.get('lastCopy');
      if (lastCopy && lastCopy.text && Date.now() - lastCopy.at < 10 * 60 * 1000) {
        showOutput(lastCopy.text);
        setStatus(`Last copied: ${LABELS[lastCopy.kind] || 'Markdown'}.`);
      }
    } catch (e) {
      /* nothing to show */
    }
  }

  function updateThemeButton(choice) {
    const label = `Theme: ${choice}`;
    $('theme').title = label;
    $('theme').setAttribute('aria-label', label);
  }

  function bind() {
    $('copy-page').addEventListener('click', (e) => copy(e.currentTarget, 'page', () => Actions.pageLink(tab, options)));
    $('copy-selection').addEventListener('click', (e) =>
      copy(e.currentTarget, 'selection', () => Actions.selection(tab, options))
    );
    $('copy-tabs').addEventListener('click', (e) => {
      const button = e.currentTarget;
      // Request first so the permission prompt stays inside the click.
      const permission = Actions.requestTabsPermission();
      copy(button, 'tabs', async () => {
        await permission;
        updateTabsButton();
        return Actions.allTabs(tab.windowId, options);
      });
    });
    $('copy-again').addEventListener('click', async () => {
      const text = $('output').value;
      if (!text) return;
      try {
        await writeClipboard(text);
        setStatus('Copied again.', 'ok');
      } catch (error) {
        setStatus(error.message, 'error');
      }
    });
    $('open-options').addEventListener('click', () => chrome.runtime.openOptionsPage());
    $('open-shortcuts').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));
    $('theme').addEventListener('click', () => updateThemeButton(Theme.next()));
  }

  async function init() {
    updateThemeButton(Theme.get());
    bind();
    try {
      [tab, options] = await Promise.all([targetTab(), loadOptions()]);
    } catch (error) {
      setStatus('Could not read the current tab.', 'error');
      return;
    }
    $('page-title').textContent = (tab && tab.title) || 'Untitled page';
    $('page-host').textContent = hostOf(tab && tab.url);
    if (!tab || !tab.url) $('copy-page').disabled = true;
    await Promise.all([updateTabsButton(), showShortcuts(), showLastCopy()]);
    document.body.dataset.ready = 'true';
  }

  init();
})();
