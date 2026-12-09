"use strict";
/**
 * Text normalization and similarity helpers.
 *
 * Kept dependency-free on purpose: the rules provider and duplicate detection
 * must work completely offline, with no API key and no model download.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeText = normalizeText;
exports.compactText = compactText;
exports.tokenize = tokenize;
exports.wordCount = wordCount;
exports.diceCoefficient = diceCoefficient;
exports.jaccard = jaccard;
exports.lcsRatio = lcsRatio;
exports.titleSimilarity = titleSimilarity;
exports.truncate = truncate;
const STOP_WORDS = new Set([
    'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'to', 'of', 'in', 'on', 'for', 'with', 'when', 'while', 'at', 'by',
    'from', 'as', 'and', 'or', 'but', 'if', 'this', 'that', 'these', 'those',
    'it', 'its', 'i', 'we', 'you', 'my', 'our', 'your', 'please', 'help',
    'more', 'than', 'over', 'under', 'about', 'after', 'before', 'into',
    'not', 'no', 'can', 'could', 'would', 'should', 'very', 'just', 'get',
    'got', 'have', 'has', 'had', 'do', 'does', 'did', 'using', 'use', 'used',
    'issue', 'issues', 'app', 'application',
    '的', '了', '在', '是', '有', '和', '就', '不', '也', '都', '把', '被',
    '这', '那', '我', '我们', '你', '请', '问', '一下', '时候', '个', '中',
]);
const WHITESPACE = /\s+/g;
/** Lowercase, strip URLs/punctuation and collapse whitespace. */
function normalizeText(input) {
    return input
        .toLowerCase()
        .replace(/https?:\/\/[^\s)]+/g, ' ')
        .replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ')
        .replace(WHITESPACE, ' ')
        .trim();
}
/** Compact form used for character-level similarity (no spaces). */
function compactText(input) {
    return normalizeText(input).replace(/\s+/g, '');
}
/** Mixed CJK/latin tokenizer: latin words plus individual CJK characters. */
function tokenize(input) {
    const normalized = normalizeText(input);
    const matches = normalized.match(/[a-z0-9]+|[\u4e00-\u9fff]/g) ?? [];
    return matches.filter((token) => !STOP_WORDS.has(token));
}
function wordCount(input) {
    const cjk = (input.match(/[\u4e00-\u9fff]/g) ?? []).length;
    const latin = input
        .replace(/[\u4e00-\u9fff]/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;
    return latin + Math.ceil(cjk / 2);
}
function bigrams(text) {
    const result = new Map();
    if (text.length < 2) {
        if (text.length === 1)
            result.set(text, 1);
        return result;
    }
    for (let i = 0; i < text.length - 1; i += 1) {
        const pair = text.slice(i, i + 2);
        result.set(pair, (result.get(pair) ?? 0) + 1);
    }
    return result;
}
/** Sørensen–Dice coefficient over character bigrams (multiset). */
function diceCoefficient(a, b) {
    const left = bigrams(a);
    const right = bigrams(b);
    if (left.size === 0 || right.size === 0)
        return 0;
    let overlap = 0;
    let leftTotal = 0;
    let rightTotal = 0;
    for (const count of left.values())
        leftTotal += count;
    for (const count of right.values())
        rightTotal += count;
    for (const [key, count] of left) {
        overlap += Math.min(count, right.get(key) ?? 0);
    }
    return (2 * overlap) / (leftTotal + rightTotal);
}
function jaccard(a, b) {
    const left = new Set(a);
    const right = new Set(b);
    if (left.size === 0 || right.size === 0)
        return 0;
    let intersection = 0;
    for (const item of left)
        if (right.has(item))
            intersection += 1;
    return intersection / (left.size + right.size - intersection);
}
/** Longest-common-subsequence ratio over compact strings. */
function lcsRatio(a, b) {
    if (a.length === 0 || b.length === 0)
        return 0;
    const rows = a.length + 1;
    const cols = b.length + 1;
    const table = new Uint16Array(rows * cols);
    for (let i = 1; i < a.length + 1; i += 1) {
        for (let j = 1; j < b.length + 1; j += 1) {
            const idx = i * cols + j;
            if (a[i - 1] === b[j - 1]) {
                table[idx] = (table[(i - 1) * cols + (j - 1)] ?? 0) + 1;
            }
            else {
                table[idx] = Math.max(table[(i - 1) * cols + j] ?? 0, table[i * cols + (j - 1)] ?? 0);
            }
        }
    }
    return (table[a.length * cols + b.length] ?? 0) / Math.max(a.length, b.length);
}
/**
 * Blended title similarity in [0, 1].
 * - token Jaccard catches reordered but equivalent wording
 * - character bigram Dice catches typos and number/format differences
 * - LCS ratio catches long titles that share most of their phrasing
 */
function titleSimilarity(a, b) {
    const left = compactText(a);
    const right = compactText(b);
    if (left.length === 0 || right.length === 0)
        return 0;
    const score = 0.3 * jaccard(tokenize(a), tokenize(b)) +
        0.4 * diceCoefficient(left, right) +
        0.3 * lcsRatio(left, right);
    return Math.round(score * 10000) / 10000;
}
function truncate(input, maxLength) {
    if (input.length <= maxLength)
        return input;
    return `${input.slice(0, maxLength - 1)}…`;
}
//# sourceMappingURL=text.js.map