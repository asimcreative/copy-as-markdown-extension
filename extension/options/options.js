'use strict';

(function () {
  const MD = window.CopyAsMarkdown;
  const { loadOptions, saveOptions } = window.CopyAsMarkdownOptions;
  const Theme = window.CopyAsMarkdownTheme;

  const form = document.getElementById('form');
  const TABS = { permissions: ['tabs'] };
  let savedTimer = 0;

  const SAMPLE_TABS = [
    { title: 'Markdown Guide', url: 'https://www.markdownguide.org/' },
    { title: 'Settings', url: 'chrome://settings/' },
    { title: 'Asim Saleem', url: 'https://www.asimsaleem.dev/' }
  ];

  function readForm() {
    const data = new FormData(form);
    return {
      linkStyle: data.get('linkStyle'),
      bullet: data.get('bullet'),
      includeSource: form.elements.includeSource.checked,
      skipInternalTabs: form.elements.skipInternalTabs.checked
    };
  }

  function fillForm(options) {
    form.querySelector(`input[name="linkStyle"][value="${options.linkStyle}"]`).checked = true;
    form.querySelector(`input[name="bullet"][value="${CSS.escape(options.bullet)}"]`).checked = true;
    form.elements.includeSource.checked = options.includeSource;
    form.elements.skipInternalTabs.checked = options.skipInternalTabs;
  }

  function renderPreview(options) {
    const link = MD.linkMarkdown('Markdown Guide', 'https://www.markdownguide.org/', options);
    const tabs = MD.tabListMarkdown(SAMPLE_TABS, Object.assign({}, options, { skipInternal: options.skipInternalTabs }));
    let selection = `## Selected heading\n\n${options.bullet} First point\n${options.bullet} Second point`;
    if (options.includeSource) selection = MD.withSource(selection, 'Markdown Guide', 'https://www.markdownguide.org/');
    document.getElementById('preview').textContent =
      `Page link\n${link}\n\nSelection\n${selection}\n\nAll tabs\n${tabs}`;
  }

  function flashSaved() {
    const el = document.getElementById('saved');
    el.textContent = 'Saved';
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => (el.textContent = ''), 1600);
  }

  async function onChange() {
    const options = await saveOptions(readForm());
    renderPreview(options);
    flashSaved();
  }

  async function refreshPermission() {
    const granted = await chrome.permissions.contains(TABS);
    const status = document.getElementById('tabs-status');
    status.textContent = granted ? 'Allowed. Copy all tabs is ready.' : 'Not allowed yet.';
    status.className = granted ? 'status-on' : 'muted';
    document.getElementById('tabs-toggle').textContent = granted ? 'Remove access' : 'Allow access';
    return granted;
  }

  async function toggleTabs() {
    const granted = await chrome.permissions.contains(TABS);
    try {
      if (granted) await chrome.permissions.remove(TABS);
      else await chrome.permissions.request(TABS);
    } catch (e) {
      /* the prompt was dismissed */
    }
    refreshPermission();
  }

  async function listShortcuts() {
    const list = document.getElementById('shortcuts');
    list.textContent = '';
    const commands = await chrome.commands.getAll();
    for (const command of commands) {
      if (!command.description) continue;
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = command.description;
      const key = document.createElement('kbd');
      key.textContent = command.shortcut || 'Not set';
      li.append(name, key);
      list.appendChild(li);
    }
  }

  async function init() {
    const options = await loadOptions();
    fillForm(options);
    renderPreview(options);
    form.addEventListener('change', onChange);

    const theme = document.getElementById('theme');
    theme.value = Theme.get();
    theme.addEventListener('change', () => Theme.set(theme.value));

    document.getElementById('tabs-toggle').addEventListener('click', toggleTabs);
    chrome.permissions.onAdded.addListener(refreshPermission);
    chrome.permissions.onRemoved.addListener(refreshPermission);
    document.getElementById('edit-shortcuts').addEventListener('click', () =>
      chrome.tabs.create({ url: 'chrome://extensions/shortcuts' })
    );

    await Promise.all([refreshPermission(), listShortcuts()]);
    document.body.dataset.ready = 'true';
  }

  init();
})();
