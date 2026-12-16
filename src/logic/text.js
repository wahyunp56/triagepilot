// Text helpers for TriagePilot — pure functions, no Forge imports.
// Used by the duplicate detector (tokenisation + similarity).

// Small English stopword list: keeps similarity focused on meaningful words.
const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with',
  'by', 'at', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been',
  'it', 'its', 'this', 'that', 'these', 'those', 'we', 'you', 'i',
  'should', 'could', 'would', 'will', 'can', 'may', 'might', 'must',
  'not', 'no', 'do', 'does', 'did', 'done', 'have', 'has', 'had',
  'if', 'then', 'than', 'when', 'where', 'which', 'who', 'whom',
  'how', 'why', 'what', 'all', 'any', 'some', 'each', 'every',
  'into', 'over', 'under', 'after', 'before', 'between', 'through',
  'please', 'also', 'just', 'very', 'more', 'most', 'other', 'same',
  'such', 'only', 'own', 'too', 'up', 'down', 'out', 'about',
]);

/**
 * Very light stemmer: strips common English suffixes so that morphological
 * variants match ("redirect" ~ "redirecting", "users" ~ "user").
 * Conservative on purpose — no dictionary, no over-stemming of short words.
 * @param {string} word
 * @returns {string}
 */
function stem(word) {
  if (word.length <= 3) return word;
  if (word.endsWith('ing') && word.length > 6) return word.slice(0, -3);
  if (word.endsWith('ed') && word.length > 5) return word.slice(0, -2);
  if (word.endsWith('es') && word.length > 4) return word.slice(0, -2);
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) return word.slice(0, -1);
  return word;
}

/**
 * Normalise free text into a deduplicated set of meaningful tokens.
 * Lowercases, splits on non-alphanumerics, drops stopwords and 1-char tokens,
 * then stems what remains.
 * @param {string} text
 * @returns {Set<string>}
 */
function tokenize(text) {
  if (!text || typeof text !== 'string') return new Set();
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map(stem);
  return new Set(tokens);
}

/**
 * Jaccard similarity between two token sets: |A ∩ B| / |A ∪ B|.
 * Returns 0 when either set is empty.
 * @param {Set<string>} a
 * @param {Set<string>} b
 * @returns {number} 0..1
 */
function jaccard(a, b) {
  if (!a || !b || a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  return intersection / (a.size + b.size - intersection);
}

/**
 * Overlap coefficient: |A ∩ B| / min(|A|, |B|). Unlike Jaccard it does not
 * punish one text for being much longer than the other — a short duplicate
 * report ("password reset crashes") contained in a long detailed one still
 * scores high. Returns 0 when either set is empty.
 */
function overlapCoefficient(a, b) {
  if (!a || !b || a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  return intersection / Math.min(a.size, b.size);
}
/**
 * Extract plain text from a Jira description field.
 * Handles: plain string, Atlassian Document Format (ADF) object, null.
 * @param {string|object|null|undefined} description
 * @returns {string}
 */
function descriptionToText(description) {
  if (!description) return '';
  if (typeof description === 'string') return description;
  if (typeof description === 'object') return extractAdfText(description);
  return '';
}

/**
 * Recursively pull text out of an ADF document.
 *
 * Inline nodes (text runs, mentions, emoji, hard breaks) inside a block are
 * concatenated WITHOUT added spaces: Jira splits a sentence into several
 * text nodes whenever formatting changes, and joining those with ' ' would
 * mangle phrases split mid-word ("Acceptance crit" + "eria:"), which broke
 * acceptance-criteria detection on real issues. Block nodes (paragraphs,
 * headings, list items, …) are separated by newlines so every paragraph —
 * including a trailing "Acceptance criteria: …" one — survives extraction.
 */
const ADF_BLOCK_TYPES = new Set([
  'doc', 'blockquote', 'bulletList', 'orderedList',
  'codeBlock', 'panel', 'table', 'tableRow', 'rule', 'expand',
  'nestedExpand', 'layoutSection', 'layoutColumn', 'decisionList',
  'taskList',
]);

function extractAdfText(node) {
  if (!node || typeof node !== 'object') return '';
  if (typeof node.text === 'string') return node.text;
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'mention' || node.type === 'emoji' || node.type === 'status') {
    return (node.attrs && (node.attrs.text || node.attrs.shortName)) || '';
  }
  if (!Array.isArray(node.content)) return '';
  const parts = node.content.map(extractAdfText);
  const hasBlockChild = node.content.some(
    (c) => c && (ADF_BLOCK_TYPES.has(c.type) || c.type === 'paragraph' || c.type === 'heading' || c.type === 'listItem'),
  );
  return hasBlockChild ? parts.filter(Boolean).join('\n') : parts.join('');
}

/** Normalised title used for exact-match detection (lowercase, punctuation stripped). */
function normaliseTitle(title) {
  if (!title || typeof title !== 'string') return '';
  return title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

module.exports = { tokenize, stem, jaccard, overlapCoefficient, descriptionToText, extractAdfText, normaliseTitle, STOPWORDS };
