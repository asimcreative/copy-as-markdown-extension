'use strict';

// Offscreen document used only to write text to the clipboard on behalf of
// the service worker. It is created for a copy and closed right after.

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.target !== 'offscreen' || message.type !== 'copy') return false;
  const buffer = document.getElementById('buffer');
  try {
    buffer.value = String(message.text || '');
    buffer.select();
    const ok = document.execCommand('copy');
    sendResponse(ok ? { ok: true } : { ok: false, error: 'The copy command was rejected.' });
  } catch (error) {
    sendResponse({ ok: false, error: error.message });
  } finally {
    buffer.value = '';
  }
  return false;
});
