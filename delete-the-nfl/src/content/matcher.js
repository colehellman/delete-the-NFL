/* global globalThis */
const DeleteTheNFL = globalThis.DeleteTheNFL || (globalThis.DeleteTheNFL = {});

/**
 * Find the nearest meaningful ancestor of an element.
 * Used by both matcher (for context scanning) and scanner (for hiding).
 *
 * Walks up from element looking for:
 * - Tag names in MEANINGFUL_ANCESTORS (article, li, section)
 * - Elements whose className contains a pattern from MEANINGFUL_CLASS_PATTERNS
 * Stops after MAX_ANCESTOR_CLIMB levels and returns whatever element it's at.
 *
 * @param {Element} element
 * @returns {Element}
 */
function findMeaningfulAncestor(element) {
  const { MEANINGFUL_ANCESTORS, MEANINGFUL_CLASS_PATTERNS, MAX_ANCESTOR_CLIMB } =
    DeleteTheNFL.constants;

  let current = element;
  let climbed = 0;

  while (current && climbed < MAX_ANCESTOR_CLIMB) {
    const tag = current.tagName ? current.tagName.toLowerCase() : '';
    if (MEANINGFUL_ANCESTORS.includes(tag)) {
      return current;
    }

    const className = current.className || '';
    // className may be an SVGAnimatedString in SVG elements — coerce to string
    const classStr = typeof className === 'string' ? className : String(className);
    if (MEANINGFUL_CLASS_PATTERNS.some((pattern) => classStr.includes(pattern))) {
      return current;
    }

    current = current.parentElement;
    climbed++;
  }

  // Return whatever element we're at (or the original if we couldn't climb at all)
  return current || element;
}

/**
 * Build a case-insensitive word-boundary regex for the given term.
 * Caches compiled regexes to avoid redundant compilation.
 *
 * @param {string} term
 * @returns {RegExp}
 */
const _regexCache = new Map();
function _buildTermRegex(term) {
  if (_regexCache.has(term)) {
    return _regexCache.get(term);
  }
  // Escape special regex characters in the term
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Use word boundaries on both sides
  const re = new RegExp(`\\b${escaped}\\b`, 'i');
  _regexCache.set(term, re);
  return re;
}

/**
 * Check a text node against all provided profiles.
 * Returns null if no match, or { profileId, keyword, requireContext } for the first match.
 *
 * @param {Text} textNode
 * @param {Array} profiles  — array of profile objects (already-loaded, may or may not be enabled)
 * @returns {{ profileId: string, keyword: string, requireContext: boolean } | null}
 */
function matchTextNode(textNode, profiles) {
  const text = textNode.data;

  // Short-circuit on empty/whitespace-only nodes
  if (!text || !text.trim()) {
    return null;
  }

  for (const profile of profiles) {
    // Skip disabled profiles
    if (!profile.enabled) {
      continue;
    }

    for (const { term, requireContext } of profile.keywords) {
      const re = _buildTermRegex(term);

      if (!re.test(text)) {
        continue;
      }

      // Always-match: keyword found — done
      if (!requireContext) {
        return { profileId: profile.id, keyword: term, requireContext: false };
      }

      // Context-required: scan the nearest meaningful ancestor's textContent
      const ancestor = findMeaningfulAncestor(textNode.parentElement);
      if (!ancestor) {
        continue;
      }

      const ancestorText = ancestor.textContent || '';
      const lowerAncestor = ancestorText.toLowerCase();

      const hasContext = profile.contextKeywords.some((ctx) =>
        lowerAncestor.includes(ctx.toLowerCase())
      );

      if (hasContext) {
        return { profileId: profile.id, keyword: term, requireContext: true };
      }
    }
  }

  return null;
}

DeleteTheNFL.matcher = { matchTextNode, findMeaningfulAncestor };
