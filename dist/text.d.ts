/**
 * Text normalization and similarity helpers.
 *
 * Kept dependency-free on purpose: the rules provider and duplicate detection
 * must work completely offline, with no API key and no model download.
 */
/** Lowercase, strip URLs/punctuation and collapse whitespace. */
export declare function normalizeText(input: string): string;
/** Compact form used for character-level similarity (no spaces). */
export declare function compactText(input: string): string;
/** Mixed CJK/latin tokenizer: latin words plus individual CJK characters. */
export declare function tokenize(input: string): string[];
export declare function wordCount(input: string): number;
/** Sørensen–Dice coefficient over character bigrams (multiset). */
export declare function diceCoefficient(a: string, b: string): number;
export declare function jaccard(a: string[], b: string[]): number;
/** Longest-common-subsequence ratio over compact strings. */
export declare function lcsRatio(a: string, b: string): number;
/**
 * Blended title similarity in [0, 1].
 * - token Jaccard catches reordered but equivalent wording
 * - character bigram Dice catches typos and number/format differences
 * - LCS ratio catches long titles that share most of their phrasing
 */
export declare function titleSimilarity(a: string, b: string): number;
export declare function truncate(input: string, maxLength: number): string;
//# sourceMappingURL=text.d.ts.map