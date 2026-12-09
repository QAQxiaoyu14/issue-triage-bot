"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BUILTIN_KEYWORDS = void 0;
exports.containsKeyword = containsKeyword;
exports.classifyByRules = classifyByRules;
const types_1 = require("./types");
const text_1 = require("./text");
/**
 * Built-in classification vocabulary. User keywords from
 * `classification.keywords` are appended (not replaced), so a project can
 * teach the bot its own jargon without losing the defaults.
 */
exports.BUILTIN_KEYWORDS = {
    bug: [
        'bug', 'crash', 'crashes', 'crashed', 'crashing', 'error', 'exception',
        'fail', 'fails', 'failed', 'failure', 'broken', 'regression', 'stack trace',
        'traceback', 'panic', 'segfault', 'hang', 'freeze', 'not working',
        "doesn't work", 'does not work', 'incorrect', 'unexpected behavior',
        'typeerror', 'null pointer', 'blank screen',
        '报错', '崩溃', '闪退', '异常', '失败', '坏了', '不可用', '不正确',
        '不符合预期', '复现', '卡死', '白屏', '无响应',
    ],
    feature: [
        'feature', 'feature request', 'enhancement', 'proposal', 'rfc',
        'add support', 'support for', 'would be nice', 'please add', 'allow',
        'implement', 'new option', 'ability to', 'wishlist',
        '建议', '希望', '新增', '功能请求', '能否增加', '能不能加', '需求', '提议',
    ],
    docs: [
        'docs', 'documentation', 'readme', 'typo', 'docstring', 'missing docs',
        'examples in docs', '文档', '文档错误', '错别字', '拼写错误',
        '说明不清', '示例缺失', '注释',
    ],
    question: [
        'question', 'how do i', 'how to', 'how can', 'why does', 'is it possible',
        'can i', 'what is', 'where is', 'usage question', 'help',
        '请问', '如何', '怎么', '为什么', '是否支持', '咨询', '求助', '怎么用',
    ],
    chore: [
        'chore', 'refactor', 'dependency', 'dependencies', 'bump', 'upgrade deps',
        'ci', 'lint', 'cleanup', 'maintenance', 'release', 'build script',
        'renovate', 'dependabot', '重构', '依赖升级', '升级依赖', '发布',
        '清理', '维护', '构建脚本',
    ],
};
const TYPE_PREFIX = [
    [/^\s*[\[(]?\s*(bug|fix)\s*[\])]?\s*[:：\-]\s*/i, 'bug'],
    [/^\s*[\[(]?\s*(feature|feat|enhancement)\s*[\])]?\s*[:：\-]\s*/i, 'feature'],
    [/^\s*[\[(]?\s*(docs?|documentation)\s*[\])]?\s*[:：\-]\s*/i, 'docs'],
    [/^\s*[\[(]?\s*(question|q|help)\s*[\])]?\s*[:：\-]\s*/i, 'question'],
    [/^\s*[\[(]?\s*(chore|ci|refactor)\s*[\])]?\s*[:：\-]\s*/i, 'chore'],
];
function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
/** Word-boundary match for latin phrases, substring match for CJK phrases. */
function containsKeyword(normalizedText, keyword) {
    const phrase = (0, text_1.normalizeText)(keyword);
    if (phrase.length === 0)
        return false;
    if (/[\u4e00-\u9fff]/.test(phrase))
        return normalizedText.includes(phrase);
    return new RegExp(`(^|\\s)${escapeRegExp(phrase)}(\\s|$)`, 'i').test(normalizedText);
}
/** Deterministic, offline classification. No API key required. */
function classifyByRules(title, body, config) {
    const normalizedTitle = (0, text_1.normalizeText)(title);
    const normalizedBody = (0, text_1.normalizeText)(body);
    const scores = {};
    const hits = {};
    for (const type of types_1.ISSUE_TYPES) {
        const vocabulary = [...exports.BUILTIN_KEYWORDS[type], ...config.classification.keywords[type]];
        const unique = new Set(vocabulary.map((keyword) => (0, text_1.normalizeText)(keyword)).filter(Boolean));
        let score = 0;
        const matched = [];
        for (const phrase of unique) {
            if (containsKeyword(normalizedTitle, phrase)) {
                score += 3;
                matched.push(phrase);
            }
            else if (containsKeyword(normalizedBody, phrase)) {
                score += 1;
                matched.push(phrase);
            }
        }
        scores[type] = score;
        hits[type] = matched;
    }
    for (const [pattern, type] of TYPE_PREFIX) {
        const match = pattern.exec(title);
        if (match) {
            scores[type] += 5;
            hits[type].push(`标题前缀「${match[1]}」`);
        }
    }
    // On equal scores, prefer the type matched by the longest / most specific
    // keyword, so a project-specific phrase beats a generic built-in word.
    const specificity = (type) => (hits[type] ?? []).reduce((max, phrase) => Math.max(max, phrase.length), 0);
    const ranking = [...types_1.ISSUE_TYPES].sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0) || specificity(b) - specificity(a));
    const winner = ranking[0] ?? config.classification.defaultType;
    const top = scores[winner] ?? 0;
    const total = types_1.ISSUE_TYPES.reduce((sum, type) => sum + (scores[type] ?? 0), 0);
    if (top === 0) {
        return {
            type: config.classification.defaultType,
            confidence: 0.35,
            reason: `标题与正文均未命中任何类型关键词，按配置回退到默认类型 ${config.classification.defaultType}（建议人工复核）。`,
            source: 'rules',
        };
    }
    const confidence = Math.round(Math.min(0.95, 0.45 + 0.5 * (top / total)) * 100) / 100;
    const distribution = types_1.ISSUE_TYPES.map((type) => `${type}=${scores[type] ?? 0}`).join(' / ');
    const matchedList = (hits[winner] ?? []).slice(0, 6).map((item) => `「${item}」`).join('、');
    return {
        type: winner,
        confidence,
        reason: `命中关键词 ${matchedList}（标题命中权重 3，正文命中权重 1）；各类型得分 ${distribution}，取最高分判定为 ${winner}。`,
        source: 'rules',
    };
}
//# sourceMappingURL=classify.js.map