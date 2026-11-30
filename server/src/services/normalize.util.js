/**
 * Normalizes a text puzzle answer by trimming, lowercasing, stripping punctuation,
 * and collapsing repeated whitespace.
 */
export function normalizeAnswer(value) {
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes and deduplicates an array of accepted answers.
 */
export function normalizeAcceptedAnswers(answers) {
  if (!Array.isArray(answers)) return [];
  const unique = new Set();
  for (const item of answers) {
    const normalized = normalizeAnswer(item);
    if (normalized) {
      unique.add(normalized);
    }
  }
  return Array.from(unique);
}
