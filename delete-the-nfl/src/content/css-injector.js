/* global globalThis, window, document */
const DeleteTheNFL = globalThis.DeleteTheNFL || (globalThis.DeleteTheNFL = {});

const STYLE_ELEMENT_ID = 'dtfl-css-rules';

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Returns true if the current hostname matches the rule's domain.
 * Supports exact match and subdomain match (e.g. "www.espn.com" matches "espn.com").
 *
 * @param {string} hostname - e.g. "www.espn.com"
 * @param {string} domain   - e.g. "espn.com"
 * @returns {boolean}
 */
function _domainMatches(hostname, domain) {
  return hostname === domain || hostname.endsWith('.' + domain);
}

/**
 * Build a CSS block for a set of selectors under a given profile name.
 *
 * @param {string}   profileName
 * @param {string[]} selectors
 * @returns {string}
 */
function _buildCssBlock(profileName, selectors) {
  const selectorList = selectors.join(',\n');
  return `/* Delete the NFL - profile: ${profileName} */\n${selectorList} {\n  display: none !important;\n}`;
}

/**
 * Collect all CSS rules that apply to the current page across all enabled profiles.
 *
 * @param {Array} enabledProfiles
 * @returns {string} Combined CSS string (may be empty).
 */
function _buildCssForPage(enabledProfiles) {
  const hostname = window.location.hostname;
  const blocks = [];

  for (const profile of enabledProfiles) {
    if (!Array.isArray(profile.siteRules)) continue;

    for (const rule of profile.siteRules) {
      if (!_domainMatches(hostname, rule.domain)) continue;
      if (!Array.isArray(rule.selectors) || rule.selectors.length === 0) continue;

      blocks.push(_buildCssBlock(profile.name, rule.selectors));
    }
  }

  return blocks.join('\n\n');
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Initialize CSS injection. Checks domain, injects rules for matching profiles.
 */
async function init() {
  const enabledProfiles = await DeleteTheNFL.storage.getEnabledProfiles();
  const css = _buildCssForPage(enabledProfiles);

  if (!css) return;

  // Remove any previously injected style element before creating a new one.
  removeAll();

  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = css;
  document.head.appendChild(style);
}

/**
 * Re-inject rules (called when profiles change).
 */
async function reinject() {
  removeAll();
  await init();
}

/**
 * Remove all injected styles.
 */
function removeAll() {
  const existing = document.getElementById(STYLE_ELEMENT_ID);
  if (existing) {
    existing.parentNode.removeChild(existing);
  }
}

// ---------------------------------------------------------------------------
// Attach to namespace
// ---------------------------------------------------------------------------

DeleteTheNFL.cssInjector = {
  init,
  reinject,
  removeAll,
};

// Auto-initialize when content script loads.
DeleteTheNFL.cssInjector.init();
