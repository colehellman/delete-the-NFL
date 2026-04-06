/* global globalThis, chrome */
const DeleteTheNFL = globalThis.DeleteTheNFL || (globalThis.DeleteTheNFL = {});

// ---------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------

/**
 * Build and return a profile row element.
 *
 * @param {Object} profile  - Profile object from storage
 * @param {number} count    - Number of elements hidden for this profile on the active tab
 * @returns {HTMLElement}
 */
function _buildProfileRow(profile, count) {
  const row = document.createElement('div');
  row.className = 'profile-row';
  row.dataset.profileId = profile.id;

  // Profile name
  const name = document.createElement('span');
  name.className = 'profile-name';
  name.textContent = profile.name;

  // Right-side controls: badge + toggle
  const controls = document.createElement('div');
  controls.className = 'profile-controls';

  // Count badge
  const badge = document.createElement('span');
  badge.className = count > 0 ? 'count-badge has-count' : 'count-badge';
  badge.textContent = count > 0 ? String(count) : '0';
  badge.setAttribute('aria-label', `${count} elements hidden`);

  // Toggle switch
  const label = document.createElement('label');
  label.className = 'toggle';
  label.setAttribute('aria-label', `Enable ${profile.name} filter`);

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = profile.enabled === true;
  checkbox.dataset.profileId = profile.id;

  const track = document.createElement('span');
  track.className = 'toggle-track';

  label.appendChild(checkbox);
  label.appendChild(track);

  controls.appendChild(badge);
  controls.appendChild(label);

  row.appendChild(name);
  row.appendChild(controls);

  return row;
}

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------

/**
 * Render all profile rows into the list container.
 *
 * @param {Object[]} profiles  - All profiles from storage
 * @param {{ [profileId: string]: number }} counts - Hidden element counts per profile
 */
function _renderProfiles(profiles, counts) {
  const list = document.getElementById('profile-list');
  // Clear existing children safely (no innerHTML)
  list.replaceChildren();

  if (!profiles || profiles.length === 0) {
    const msg = document.createElement('p');
    msg.className = 'empty-message';
    msg.textContent = 'No profiles configured';
    list.appendChild(msg);
    return;
  }

  for (const profile of profiles) {
    const count = counts[profile.id] || 0;
    const row = _buildProfileRow(profile, count);
    list.appendChild(row);
  }
}

// ---------------------------------------------------------------------------
// Event handling
// ---------------------------------------------------------------------------

/**
 * Handle toggle changes: persist the updated enabled state and notify the
 * background service worker so all content scripts rescan.
 *
 * @param {Event} event
 */
async function _onToggleChange(event) {
  const checkbox = event.target;
  if (checkbox.type !== 'checkbox') return;

  const { profileId } = checkbox.dataset;
  if (!profileId) return;

  const profile = await DeleteTheNFL.storage.getProfile(profileId);
  if (!profile) return;

  profile.enabled = checkbox.checked;
  await DeleteTheNFL.storage.saveProfile(profile);

  chrome.runtime.sendMessage({ type: 'PROFILES_UPDATED' }).catch(() => {
    // Background may not be ready — safe to ignore
  });
}

// ---------------------------------------------------------------------------
// Initialise
// ---------------------------------------------------------------------------

async function init() {
  // Wire up toggle changes via event delegation on the list container
  document.getElementById('profile-list').addEventListener('change', _onToggleChange);

  // Open options page when the footer link is clicked
  document.getElementById('options-link').addEventListener('click', (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  // Fetch profiles and counts in parallel
  const [profiles, countsResponse] = await Promise.all([
    DeleteTheNFL.storage.getAllProfiles(),
    new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'GET_COUNTS' }, (response) => {
        // Swallow any lastError (e.g. background not yet ready on first install)
        void chrome.runtime.lastError;
        resolve(response || {});
      });
    }),
  ]);

  const counts = countsResponse.counts || {};
  _renderProfiles(profiles, counts);
}

document.addEventListener('DOMContentLoaded', init);
