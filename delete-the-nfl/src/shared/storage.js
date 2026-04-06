/* global globalThis, chrome */
const DeleteTheNFL = globalThis.DeleteTheNFL || (globalThis.DeleteTheNFL = {});

/**
 * Storage layer for Delete the NFL.
 *
 * Profile shape:
 * {
 *   id: string,
 *   name: string,
 *   enabled: boolean,
 *   keywords: [{ term: string, requireContext: boolean }],
 *   contextKeywords: string[],
 *   siteRules: [{ domain: string, selectors: string[] }],
 *   whitelist: string[]
 * }
 *
 * All profiles are stored as a single object keyed by profile id under
 * STORAGE_KEY in chrome.storage.sync.
 */

const { STORAGE_KEY } = DeleteTheNFL.constants;

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Read the raw profiles map { [id]: Profile } from storage. */
function _readRaw() {
  return new Promise((resolve, reject) => {
    chrome.storage.sync.get(STORAGE_KEY, (result) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve(result[STORAGE_KEY] || {});
      }
    });
  });
}

/** Persist the raw profiles map back to storage. */
function _writeRaw(profilesMap) {
  return new Promise((resolve, reject) => {
    chrome.storage.sync.set({ [STORAGE_KEY]: profilesMap }, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve();
      }
    });
  });
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Returns all profiles as an array. */
async function getAllProfiles() {
  const map = await _readRaw();
  return Object.values(map);
}

/** Returns a single profile by id, or undefined if not found. */
async function getProfile(id) {
  const map = await _readRaw();
  return map[id];
}

/** Creates or updates a profile (upsert by id). */
async function saveProfile(profile) {
  const map = await _readRaw();
  map[profile.id] = profile;
  await _writeRaw(map);
}

/** Removes a profile by id. */
async function deleteProfile(id) {
  const map = await _readRaw();
  delete map[id];
  await _writeRaw(map);
}

/** Clears all profiles and re-populates with defaults. */
async function resetToDefaults() {
  const defaultProfiles = DeleteTheNFL.defaults.getDefaultProfiles();
  const map = {};
  for (const profile of defaultProfiles) {
    map[profile.id] = profile;
  }
  await _writeRaw(map);
}

/**
 * If storage is empty, populate it with the default profiles.
 * Safe to call on every startup — it is a no-op when profiles already exist.
 */
async function initializeStorage() {
  const map = await _readRaw();
  if (Object.keys(map).length === 0) {
    await resetToDefaults();
  }
}

/** Returns only profiles where enabled === true. */
async function getEnabledProfiles() {
  const profiles = await getAllProfiles();
  return profiles.filter((p) => p.enabled === true);
}

// ---------------------------------------------------------------------------
// Attach to namespace
// ---------------------------------------------------------------------------

DeleteTheNFL.storage = {
  getAllProfiles,
  getProfile,
  saveProfile,
  deleteProfile,
  resetToDefaults,
  initializeStorage,
  getEnabledProfiles,
};
