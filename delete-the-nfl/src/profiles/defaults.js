/* global globalThis */
const DeleteTheNFL = globalThis.DeleteTheNFL || (globalThis.DeleteTheNFL = {});

const NFL_DEFAULT_PROFILE = {
  id: 'nfl',
  name: 'NFL',
  enabled: true,

  keywords: [
    // Always-match: no NFL-specific context needed
    { term: 'NFL',              requireContext: false },
    { term: 'Super Bowl',       requireContext: false },
    { term: 'NFC',              requireContext: false },
    { term: 'AFC',              requireContext: false },
    { term: 'halftime show',    requireContext: false },
    { term: 'Pro Bowl',         requireContext: false },
    { term: 'NFL Draft',        requireContext: false },
    { term: 'fantasy football', requireContext: false },

    // Context-required: only hide when near NFL-specific terms
    // Team names
    { term: 'Cowboys',    requireContext: true },
    { term: 'Eagles',     requireContext: true },
    { term: 'Bears',      requireContext: true },
    { term: 'Lions',      requireContext: true },
    { term: 'Vikings',    requireContext: true },
    { term: 'Giants',     requireContext: true },
    { term: 'Panthers',   requireContext: true },
    { term: 'Cardinals',  requireContext: true },
    { term: 'Falcons',    requireContext: true },
    { term: 'Dolphins',   requireContext: true },
    { term: 'Ravens',     requireContext: true },
    { term: 'Bengals',    requireContext: true },
    { term: 'Chargers',   requireContext: true },
    { term: 'Colts',      requireContext: true },
    { term: 'Saints',     requireContext: true },
    { term: 'Titans',     requireContext: true },
    { term: 'Broncos',    requireContext: true },
    { term: 'Jets',       requireContext: true },
    { term: 'Rams',       requireContext: true },
    { term: 'Jaguars',    requireContext: true },
    { term: 'Chiefs',     requireContext: true },
    { term: 'Bills',      requireContext: true },
    { term: 'Packers',    requireContext: true },
    { term: 'Steelers',   requireContext: true },
    { term: '49ers',      requireContext: true },
    { term: 'Seahawks',   requireContext: true },
    { term: 'Commanders', requireContext: true },
    { term: 'Texans',     requireContext: true },
    { term: 'Browns',     requireContext: true },
    { term: 'Buccaneers', requireContext: true },
    { term: 'Patriots',   requireContext: true },
    // Generic football terms moved here so NCAA content is not affected
    { term: 'touchdown',  requireContext: true },
    { term: 'quarterback', requireContext: true },
    { term: 'end zone',   requireContext: true },
  ],

  // NFL-specific context words — generic football terms deliberately excluded
  // so that college football content is not caught as collateral
  contextKeywords: [
    'NFL',
    'Super Bowl',
    'playoff',
    'draft pick',
    'free agent',
    'franchise tag',
    'salary cap',
    'trade deadline',
    'Pro Bowl',
    'NFC',
    'AFC',
    'Monday Night Football',
    'Sunday Night Football',
    'Thursday Night Football',
    'NFL Draft',
    'combine',
    'preseason',
    'regular season',
    'postseason',
    'wild card',
    'divisional round',
    'conference championship',
  ],

  siteRules: [
    {
      domain: 'espn.com',
      selectors: [
        '[data-sport="football:nfl"]',
        'a[href*="/nfl/"]',
        '.nfl',
      ],
    },
    {
      domain: 'cbssports.com',
      selectors: [
        'a[href*="/nfl/"]',
        '[data-sport="nfl"]',
      ],
    },
    {
      domain: 'foxsports.com',
      selectors: [
        'a[href*="/nfl/"]',
        '[data-sport="nfl"]',
      ],
    },
    {
      domain: 'sports.yahoo.com',
      selectors: [
        'a[href*="/nfl/"]',
      ],
    },
  ],

  whitelist: [],
};

function getDefaultProfiles() {
  return [NFL_DEFAULT_PROFILE];
}

DeleteTheNFL.defaults = {
  NFL_DEFAULT_PROFILE,
  getDefaultProfiles,
};
