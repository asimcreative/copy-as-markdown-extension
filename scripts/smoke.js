'use strict';

// End-to-end smoke test: loads the unpacked extension in Chromium, opens a
// local fixture page and drives the popup, the service worker and the
// options page.
// Usage: npm run smoke   (SMOKE_SCREENSHOTS=<dir> saves screenshots, HEADED=1 shows the browser)
//
// Playwright cannot click the toolbar button or answer permission prompts,
// so a temporary copy of the extension gets a host permission for
// http://127.0.0.1/* (instead of the activeTab grant a click gives) and the
// optional "tabs" permission up front. The shipped manifest is not changed.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const fixture = fs.readFileSync(path.join(root, 'test', 'fixtures', 'smoke.html'));
const pngIcon = fs.readFileSync(path.join(root, 'extension', 'icons', 'icon-48.png'));
const shotDir = process.env.SMOKE_SCREENSHOTS || '';

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(fixture);
    }
    if (url.pathname.startsWith('/img/')) {
      res.writeHead(200, { 'content-type': 'image/png' });
      return res.end(pngIcon);
    }
    res.writeHead(404);
    res.end();
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

function prepareExtension() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cam-ext-'));
  fs.cpSync(path.join(root, 'extension'), dir, { recursive: true });
  const manifestPath = path.join(dir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.host_permissions = ['http://127.0.0.1/*'];
  manifest.permissions = manifest.permissions.concat(manifest.optional_permissions || []);
  delete manifest.optional_permissions;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  return dir;
}

/** Playwright's own Chromium if installed, else any Playwright-managed build on this machine. */
function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  try {
    if (fs.existsSync(chromium.executablePath())) return undefined;
  } catch (e) {
    /* fall through */
  }
  const cache =
    process.env.PLAYWRIGHT_BROWSERS_PATH ||
    (process.platform === 'win32'
      ? path.join(process.env.LOCALAPPDATA || '', 'ms-playwright')
      : path.join(os.homedir(), process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright'));
  if (!fs.existsSync(cache)) return undefined;
  const builds = fs
    .readdirSync(cache)
    .filter((name) => /^chromium-\d+$/.test(name))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const build of builds) {
    const hit = [
      path.join(cache, build, 'chrome-win64', 'chrome.exe'),
      path.join(cache, build, 'chrome-win', 'chrome.exe'),
      path.join(cache, build, 'chrome-linux', 'chrome'),
      path.join(cache, build, 'chrome-linux64', 'chrome'),
      path.join(cache, build, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium')
    ].find((p) => fs.existsSync(p));
    if (hit) return hit;
  }
  return undefined;
}

async function shot(page, name) {
  if (!shotDir) return;
  fs.mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: path.join(shotDir, name), fullPage: true });
}

async function main() {
  const server = await startServer();
  const base = `http://127.0.0.1:${server.address().port}/`;
  const extDir = prepareExtension();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cam-profile-'));
  const executablePath = findChromium();

  const context = await chromium.launchPersistentContext(profile, {
    headless: !process.env.HEADED,
    executablePath,
    args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`]
  });

  try {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker');
    const extensionId = new URL(worker.url()).host;
    console.log(`browser: Chromium ${context.browser() ? context.browser().version() : ''} (${executablePath || 'playwright default'})`);
    console.log(`extension id: ${extensionId}`);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    // Suggested shortcuts that clash with browser shortcuts are silently dropped.
    const commands = await worker.evaluate(() => chrome.commands.getAll());
    const own = commands.filter((c) => c.name !== '_execute_action');
    for (const command of own) assert.ok(command.shortcut, `shortcut for ${command.name}`);
    console.log(`shortcuts: ${own.map((c) => `${c.name}=${c.shortcut}`).join(', ')}`);

    const page = await context.newPage();
    await page.goto(base);
    const tabId = await worker.evaluate(async (url) => {
      const tabs = await chrome.tabs.query({});
      const tab = tabs.find((t) => t.url === url);
      return tab ? tab.id : null;
    }, base);
    assert.ok(Number.isInteger(tabId), 'fixture tab id');

    // Popup: page link
    const popup = await context.newPage();
    await popup.setViewportSize({ width: 390, height: 640 });
    await popup.goto(`chrome-extension://${extensionId}/popup/popup.html?tabId=${tabId}`);
    await popup.waitForSelector('body[data-ready="true"]');
    assert.equal(await popup.textContent('#page-title'), 'Smoke Fixture');
    await popup.click('#copy-page');
    await popup.waitForSelector('#status.ok');
    const link = await popup.inputValue('#output');
    assert.equal(link, `[Smoke Fixture](${base})`);
    assert.equal(await popup.evaluate(() => navigator.clipboard.readText().then((t) => t.replace(/\r\n/g, '\n'))), link);
    console.log(`popup page link: ${link}`);

    // Popup: selection across the whole article
    await page.evaluate(() => {
      const range = document.createRange();
      range.selectNodeContents(document.getElementById('article'));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    });
    await popup.click('#copy-selection');
    await popup.waitForFunction(() => document.getElementById('output').value.includes('## Install'));
    const selection = await popup.inputValue('#output');
    for (const expected of [
      '## Install',
      `Run the **installer** and read the [guide](${base}docs/guide).`,
      '```sh\nnpm install\nnpm test\n```',
      '- one\n- two *items*',
      '| Name | Value |\n| --- | --- |\n| size | 42 |',
      '> Quoted text',
      `![Logo](${base}img/logo.png)`
    ]) {
      assert.ok(selection.includes(expected), `selection contains ${JSON.stringify(expected)}\n---\n${selection}`);
    }
    console.log(`popup selection: ${selection.split('\n').length} lines of Markdown`);
    await shot(popup, 'popup-light.png');

    // Popup: all tabs
    await popup.click('#copy-tabs');
    await popup.waitForFunction(() => document.getElementById('output').value.startsWith('- ['));
    const tabsList = await popup.inputValue('#output');
    assert.ok(tabsList.includes(`- [Smoke Fixture](${base})`), tabsList);
    console.log(`popup all tabs: ${tabsList.split('\n').length} item(s)`);

    // Service worker path used by the context menu and the shortcuts.
    const fromWorker = await worker.evaluate(async (id) => {
      const tab = await chrome.tabs.get(id);
      return run(tab, 'selection', async () => Actions.selection(tab, await loadOptions()));
    }, tabId);
    assert.ok(fromWorker && fromWorker.includes('| size | 42 |'), 'worker selection');
    assert.equal(await popup.evaluate(() => navigator.clipboard.readText().then((t) => t.replace(/\r\n/g, '\n'))), fromWorker);
    const image = await worker.evaluate(async ({ id, src }) => {
      const tab = await chrome.tabs.get(id);
      return run(tab, 'image', () => Actions.image(tab, { srcUrl: src, frameId: 0 }));
    }, { id: tabId, src: `${base}img/logo.png` });
    assert.equal(image, `![Logo](${base}img/logo.png)`);
    console.log('service worker: selection and image copied to the clipboard through the offscreen document');

    // Options: reference links and "*" bullets change the output.
    const options = await context.newPage();
    await options.goto(`chrome-extension://${extensionId}/options/options.html`);
    await options.waitForSelector('body[data-ready="true"]');
    await options.check('input[name="linkStyle"][value="reference"]');
    await options.check('input[name="bullet"][value="*"]', { force: true });
    await options.waitForFunction(() => document.getElementById('preview').textContent.includes('* [Markdown Guide][1]'));
    await shot(options, 'options-light.png');
    const stored = await worker.evaluate(() => chrome.storage.sync.get(null));
    assert.equal(stored.linkStyle, 'reference');
    assert.equal(stored.bullet, '*');

    await popup.reload();
    await popup.waitForSelector('body[data-ready="true"]');
    await popup.click('#copy-page');
    await popup.waitForFunction(() => document.getElementById('output').value.includes('[1]:'));
    assert.equal(await popup.inputValue('#output'), `[Smoke Fixture][1]\n\n[1]: ${base}`);
    console.log('options: reference links and "*" bullets applied');

    // Dark theme screenshot (front tab, so colour transitions are not throttled)
    await popup.bringToFront();
    await popup.click('#theme'); // system -> light
    await popup.click('#theme'); // light -> dark
    assert.equal(await popup.getAttribute('html', 'data-theme'), 'dark');
    await popup.waitForTimeout(300); // let colour transitions finish
    await shot(popup, 'popup-dark.png');

    console.log('smoke test passed');
  } finally {
    await Promise.race([context.close(), new Promise((resolve) => setTimeout(resolve, 5000))]);
    server.close();
    fs.rmSync(extDir, { recursive: true, force: true });
    try {
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
    } catch (e) {
      /* Chromium may still hold files on Windows; the OS temp cleanup removes them */
    }
  }
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);
