/* global globalThis */
const DeleteTheNFL = globalThis.DeleteTheNFL || (globalThis.DeleteTheNFL = {});

DeleteTheNFL.constants = {
  STORAGE_KEY: 'deleteTheNfl_profiles',
  DEFAULT_PROFILE_ID: 'nfl',
  BADGE_COLORS: { active: '#e53e3e', inactive: '#a0aec0' },
  SCAN_DEBOUNCE_MS: 200,
  MAX_ANCESTOR_CLIMB: 3,
  MEANINGFUL_ANCESTORS: ['article', 'li', 'section'],
  MEANINGFUL_CLASS_PATTERNS: ['card', 'item', 'story', 'post', 'feed', 'news'],
};
