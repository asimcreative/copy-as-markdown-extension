'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_OPTIONS, normalizeOptions, loadOptions, saveOptions } = require('../extension/lib/options.js');

function memoryArea(initial = {}) {
  const data = { ...initial };
  return {
    data,
    async get(defaults) {
      return { ...defaults, ...data };
    },
    async set(values) {
      Object.assign(data, values);
    }
  };
}

test('defaults are inline links, dash bullets, no source line, internal tabs skipped', () => {
  assert.deepEqual(normalizeOptions(undefined), { ...DEFAULT_OPTIONS });
  assert.deepEqual(DEFAULT_OPTIONS, { linkStyle: 'inline', bullet: '-', includeSource: false, skipInternalTabs: true });
});

test('valid values are kept and invalid ones replaced', () => {
  assert.deepEqual(normalizeOptions({ linkStyle: 'reference', bullet: '+', includeSource: true, skipInternalTabs: false }), {
    linkStyle: 'reference',
    bullet: '+',
    includeSource: true,
    skipInternalTabs: false
  });
  assert.deepEqual(normalizeOptions({ linkStyle: 'wiki', bullet: '#', includeSource: 'yes', extra: 1 }), { ...DEFAULT_OPTIONS });
});

test('loadOptions and saveOptions round-trip through a storage area', async () => {
  const area = memoryArea({ bullet: '*' });
  assert.equal((await loadOptions(area)).bullet, '*');
  const saved = await saveOptions({ linkStyle: 'reference', bullet: 'x' }, area);
  assert.deepEqual(saved, { ...DEFAULT_OPTIONS, linkStyle: 'reference' });
  assert.equal(area.data.linkStyle, 'reference');
  assert.equal(area.data.bullet, '-');
});

test('loadOptions falls back to defaults when storage fails', async () => {
  const broken = { get: async () => { throw new Error('quota'); } };
  assert.deepEqual(await loadOptions(broken), { ...DEFAULT_OPTIONS });
});
