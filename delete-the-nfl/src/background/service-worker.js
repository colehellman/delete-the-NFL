/* global chrome, importScripts */

// Load shared modules into the service worker global scope.
// globalThis is used by each module so they work here without a `window` object.
importScripts(
  '../shared/constants.js',
  '../profiles/defaults.js',
  '../shared/storage.js'
);

// Bring the namespace into a local variable for convenience.
const DeleteTheNFL = globalThis.DeleteTheNFL; // eslint-disable-line no-undef

// ---------------------------------------------------------------------------
// Install — initialize storage with default profiles if empty
// ---------------------------------------------------------------------------

chrome.runtime.onInstalled.addListener(async () => {
  await DeleteTheNFL.storage.initializeStorage();
});

// ---------------------------------------------------------------------------
// Per-tab hidden counts  { [tabId]: { [profileId]: number } }
// ---------------------------------------------------------------------------

const tabCounts = {};

// ---------------------------------------------------------------------------
// Badge helpers
// ---------------------------------------------------------------------------

const { BADGE_COLORS } = DeleteTheNFL.constants;

/**
 * Update the extension badge for the given tab based on current counts.
 *
 * @param {number} tabId
 * @param {{ [profileId: string]: number }} counts
 */
function _updateBadge(tabId, counts) {
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);

  if (total > 0) {
    chrome.action.setBadgeText({ text: String(total), tabId });
    chrome.action.setBadgeBackgroundColor({ color: BADGE_COLORS.active, tabId });
  } else {
    chrome.action.setBadgeText({ text: '', tabId });
  }
}

// ---------------------------------------------------------------------------
// Broadcast helper
// ---------------------------------------------------------------------------

/**
 * Send a message to every tab that has a content script.
 * Errors are silently swallowed — tabs without a content script will reject.
 *
 * @param {{ type: string }} message
 */
function _broadcastToAllTabs(message) {
  chrome.tabs.query({}, (tabs) => {
    for (const tab of tabs) {
      chrome.tabs.sendMessage(tab.id, message).catch(() => {
        // Tab may not have content script — ignore
      });
    }
  });
}

// ---------------------------------------------------------------------------
// Message handler
// ---------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Content script reports how many elements it hid on its tab
  if (message.type === 'UPDATE_COUNTS' && sender.tab) {
    tabCounts[sender.tab.id] = message.counts;
    _updateBadge(sender.tab.id, message.counts);
    return;
  }

  // Popup requests the counts for the currently-active tab
  if (message.type === 'GET_COUNTS') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs[0]?.id;
      sendResponse({ counts: tabCounts[tabId] || {} });
    });
    return true; // keep message channel open for async response
  }

  // Popup/options page signals that profiles were saved — broadcast to all tabs
  if (message.type === 'PROFILES_UPDATED') {
    _broadcastToAllTabs({ type: 'PROFILES_CHANGED' });
    return;
  }
});

// ---------------------------------------------------------------------------
// Clean up counts when a tab is closed
// ---------------------------------------------------------------------------

chrome.tabs.onRemoved.addListener((tabId) => {
  delete tabCounts[tabId];
});

// ---------------------------------------------------------------------------
// Watch for storage changes and broadcast so content scripts can rescan
// ---------------------------------------------------------------------------

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes[DeleteTheNFL.constants.STORAGE_KEY]) {
    _broadcastToAllTabs({ type: 'PROFILES_CHANGED' });
  }
});
