// Duplicate detection between Jira issues — pure functions, no Forge imports.
//
// Two issues are likely duplicates when their titles and descriptions share
// most of their meaningful words. The score blends title similarity (0.6)
// and description similarity (0.4) via Jaccard on token sets, so a shared
// title with different bodies still surfaces, while a shared boilerplate
// body alone does not.

const { tokenize, jaccard, descriptionToText, normaliseTitle } = require('./text');

const DEFAULT_THRESHOLD = 0.45;
const MAX_RESULTS = 5;

/**
 * Similarity between two issues, 0..1.
 * @param {object} a - Jira issue ({ key, fields: { summary, description } })
 * @param {object} b - Jira issue
 * @returns {{ score: number, titleScore: number, descScore: number, exactTitle: boolean }}
 */
function similarity(a, b) {
  const aTitle = (a.fields && a.fields.summary) || '';
  const bTitle = (b.fields && b.fields.summary) || '';
  const exactTitle = normaliseTitle(aTitle) !== '' && normaliseTitle(aTitle) === normaliseTitle(bTitle);

  const titleScore = jaccard(tokenize(aTitle), tokenize(bTitle));
  const descScore = jaccard(
    tokenize(descriptionToText(a.fields && a.fields.description)),
    tokenize(descriptionToText(b.fields && b.fields.description)),
  );
  const score = exactTitle ? 1 : 0.6 * titleScore + 0.4 * descScore;
  return { score, titleScore, descScore, exactTitle };
}

/**
 * Find likely duplicates of `target` among `candidates`.
 * @param {object} target - the issue to compare against
 * @param {object[]} candidates - other issues in the same project
 * @param {number} [threshold=0.45] - minimum score to report
 * @param {number} [maxResults=5] - cap on returned matches
 * @returns {Array<{ key: string, summary: string, score: number, reason: string }>}
 */
function findDuplicates(target, candidates, threshold = DEFAULT_THRESHOLD, maxResults = MAX_RESULTS) {
  const targetKey = target.key;
  const results = [];
  for (const candidate of candidates || []) {
    if (!candidate || candidate.key === targetKey) continue;
    const { score, exactTitle } = similarity(target, candidate);
    if (score < threshold) continue;
    const summary = (candidate.fields && candidate.fields.summary) || '';
    results.push({
      key: candidate.key,
      summary,
      score: Math.round(score * 100) / 100,
      reason: exactTitle
        ? 'Identical title'
        : score >= 0.75
          ? 'Very similar title and description'
          : score >= 0.6
            ? 'Similar title and description'
            : 'Possibly the same work — review the wording',
    });
  }
  results.sort((x, y) => y.score - x.score);
  return results.slice(0, maxResults);
}

/**
 * Cluster all issues in a project into duplicate groups (pairwise scan).
 * Used by the project page. O(n²) on purpose — n is capped at 100 by the
 * JQL fetch, so this is at most ~5,000 cheap comparisons.
 * @param {object[]} issues
 * @param {number} [threshold=0.45]
 * @returns {Array<{ members: string[], topScore: number }>} groups of 2+ keys
 */
function clusterDuplicates(issues, threshold = DEFAULT_THRESHOLD) {
  const list = (issues || []).filter(Boolean);
  const seen = new Set();
  const groups = [];
  for (let i = 0; i < list.length; i += 1) {
    if (seen.has(list[i].key)) continue;
    const group = [list[i].key];
    let topScore = 0;
    for (let j = i + 1; j < list.length; j += 1) {
      if (seen.has(list[j].key)) continue;
      const { score } = similarity(list[i], list[j]);
      if (score >= threshold) {
        group.push(list[j].key);
        seen.add(list[j].key);
        topScore = Math.max(topScore, score);
      }
    }
    if (group.length > 1) {
      seen.add(list[i].key);
      groups.push({ members: group, topScore: Math.round(topScore * 100) / 100 });
    }
  }
  groups.sort((a, b) => b.topScore - a.topScore);
  return groups;
}

module.exports = { similarity, findDuplicates, clusterDuplicates, DEFAULT_THRESHOLD, MAX_RESULTS };
