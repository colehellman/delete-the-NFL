/* global globalThis, chrome, document, NodeFilter, MutationObserver */
const DeleteTheNFL = globalThis.DeleteTheNFL || (globalThis.DeleteTheNFL = {});

// Note on iframe support: this content script runs inside iframes automatically
// because the manifest declares "all_frames": true on the content_scripts entry.
// No additional iframe-specific logic is needed here.

(function () {
  // Tags whose text content should never be scanned
  const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'textarea', 'input']);

  // Internal state
  let _observer = null;
  let _debounceTimer = null;
  let _hiddenCounts = {}; // { [profileId]: number }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  /**
   * Returns true if the element (or any ancestor) is already invisible via
   * inline style. We check only inline styles to avoid a costly
   * getComputedStyle call on every node during the tree walk.
   * @param {Element} el
   * @returns {boolean}
   */
  function _isInlineHidden(el) {
    let current = el;
    while (current) {
      const style = current.style;
      if (style) {
        if (style.display === 'none' || style.visibility === 'hidden') {
          return true;
        }
      }
      current = current.parentElement;
    }
    return false;
  }

  /**
   * Returns true if the given node is inside a tag we should skip.
   * @param {Node} node
   * @returns {boolean}
   */
  function _inSkippedTag(node) {
    let current = node.parentElement;
    while (current) {
      if (SKIP_TAGS.has(current.tagName.toLowerCase())) {
        return true;
      }
      current = current.parentElement;
    }
    return false;
  }

  /**
   * Collect all text nodes under `root`, skipping skip-tag subtrees and
   * already-scanned ancestors.
   * @param {Node} root
   * @returns {Text[]}
   */
  function _collectTextNodes(root) {
    const nodes = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        // Skip nodes inside ignored tags
        if (_inSkippedTag(node)) {
          return NodeFilter.FILTER_REJECT;
        }
        // Skip very short text nodes — too brief to contain a meaningful keyword
        if (node.nodeValue.length < 2) {
          return NodeFilter.FILTER_SKIP;
        }
        const parent = node.parentElement;
        // Skip nodes whose nearest element ancestor is already scanned
        if (parent && parent.dataset && parent.dataset.dtflScanned === 'true') {
          return NodeFilter.FILTER_REJECT;
        }
        // Skip nodes inside elements that are already hidden (inline style)
        if (parent && _isInlineHidden(parent)) {
          return NodeFilter.FILTER_SKIP;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    let node;
    while ((node = walker.nextNode())) {
      nodes.push(node);
    }
    return nodes;
  }

  /**
   * Hide an element and track the count for the given profile.
   * @param {Element} element
   * @param {string} profileId
   */
  function _hideElement(element, profileId) {
    if (element.dataset.dtflHidden === 'true') {
      // Already hidden — don't double-count
      return;
    }
    element.style.display = 'none';
    element.dataset.dtflHidden = 'true';
    _hiddenCounts[profileId] = (_hiddenCounts[profileId] || 0) + 1;
  }

  /**
   * Unhide all elements that were hidden by this extension.
   */
  function _unhideAll() {
    const hidden = document.querySelectorAll('[data-dtfl-hidden="true"]');
    hidden.forEach((el) => {
      el.style.display = '';
      delete el.dataset.dtflHidden;
    });
    _hiddenCounts = {};
  }

  /**
   * Send current hidden counts to the background service worker.
   */
  function _sendCounts() {
    try {
      chrome.runtime.sendMessage({ type: 'UPDATE_COUNTS', counts: { ..._hiddenCounts } });
    } catch (_e) {
      // Extension context may be invalidated on reload — swallow silently
    }
  }

  /**
   * Scan text nodes under `root` against `profiles` and hide matched elements.
   * @param {Node} root
   * @param {Array} profiles
   */
  function _scanRoot(root, profiles) {
    if (!profiles || profiles.length === 0) return;

    const textNodes = _collectTextNodes(root);

    for (const textNode of textNodes) {
      const match = DeleteTheNFL.matcher.matchTextNode(textNode, profiles);

      if (match) {
        const ancestor = DeleteTheNFL.matcher.findMeaningfulAncestor(textNode.parentElement);
        if (ancestor) {
          _hideElement(ancestor, match.profileId);
          // Mark the ancestor as scanned so we don't redundantly re-process its children
          ancestor.dataset.dtflScanned = 'true';
        }
      } else {
        // Mark the immediate parent as scanned so subsequent MutationObserver
        // passes skip nodes that have already been checked and found clean.
        const parent = textNode.parentElement;
        if (parent) {
          parent.dataset.dtflScanned = 'true';
        }
      }
    }
  }

  /**
   * Clear all `data-dtfl-scanned` markers so a fresh rescan works correctly.
   */
  function _clearScannedMarkers() {
    const marked = document.querySelectorAll('[data-dtfl-scanned]');
    marked.forEach((el) => {
      delete el.dataset.dtflScanned;
    });
  }

  // ---------------------------------------------------------------------------
  // MutationObserver
  // ---------------------------------------------------------------------------

  /**
   * Build a debounced scan function for MutationObserver callbacks.
   * @param {function(): Promise<void>} scanFn
   * @returns {function(MutationRecord[]): void}
   */
  function _makeMutationHandler(scanFn) {
    return function (mutations) {
      if (_debounceTimer !== null) {
        clearTimeout(_debounceTimer);
      }
      _debounceTimer = setTimeout(async () => {
        _debounceTimer = null;
        // Collect unique roots to scan (added nodes + characterData targets)
        const roots = new Set();
        for (const mutation of mutations) {
          if (mutation.type === 'childList') {
            mutation.addedNodes.forEach((node) => {
              if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.TEXT_NODE) {
                roots.add(node);
              }
            });
          } else if (mutation.type === 'characterData') {
            if (mutation.target.parentElement) {
              roots.add(mutation.target.parentElement);
            }
          }
        }
        await scanFn(roots);
      }, DeleteTheNFL.constants.SCAN_DEBOUNCE_MS);
    };
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Start scanning. Call once when content script loads.
   * Fetches enabled profiles from storage, does initial scan, sets up observer.
   */
  async function init() {
    const profiles = await DeleteTheNFL.storage.getEnabledProfiles();

    // Initial full-page scan
    _scanRoot(document.body || document.documentElement, profiles);
    _sendCounts();

    // MutationObserver for dynamic content
    const mutationHandler = _makeMutationHandler(async (roots) => {
      // Re-fetch profiles in case they changed between mutations
      const currentProfiles = await DeleteTheNFL.storage.getEnabledProfiles();
      roots.forEach((root) => _scanRoot(root, currentProfiles));
      _sendCounts();
    });

    _observer = new MutationObserver(mutationHandler);
    _observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }

  /**
   * Re-scan the entire page. Called when profiles change.
   */
  async function rescan() {
    // Stop observer while we reset state
    if (_observer) {
      _observer.disconnect();
    }
    if (_debounceTimer !== null) {
      clearTimeout(_debounceTimer);
      _debounceTimer = null;
    }

    // Unhide everything and clear scanned markers
    _unhideAll();
    _clearScannedMarkers();

    // Re-initialize from scratch
    await init();
  }

  /**
   * Stop scanning and unhide all hidden elements.
   */
  function stop() {
    if (_observer) {
      _observer.disconnect();
      _observer = null;
    }
    if (_debounceTimer !== null) {
      clearTimeout(_debounceTimer);
      _debounceTimer = null;
    }
    _unhideAll();
    _clearScannedMarkers();
    _sendCounts();
  }

  /**
   * Get current hidden counts: { [profileId]: number }
   * @returns {{ [profileId: string]: number }}
   */
  function getHiddenCounts() {
    return { ..._hiddenCounts };
  }

  // ---------------------------------------------------------------------------
  // Attach to namespace
  // ---------------------------------------------------------------------------

  DeleteTheNFL.scanner = { init, rescan, stop, getHiddenCounts };
})();

// Auto-initialize when content script loads
DeleteTheNFL.scanner.init();

// Listen for profile changes broadcast from the background service worker.
// When profiles are updated, re-inject CSS rules and rescan the page.
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'PROFILES_CHANGED') {
    DeleteTheNFL.cssInjector.reinject();
    DeleteTheNFL.scanner.rescan();
  }
});
