"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.triageIssue = triageIssue;
const types_1 = require("./types");
const classify_1 = require("./classify");
const priority_1 = require("./priority");
const quality_1 = require("./quality");
const dedup_1 = require("./dedup");
const labels_1 = require("./labels");
const comment_1 = require("./comment");
function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}
function normalizeType(value, fallback) {
    return types_1.ISSUE_TYPES.includes(value) ? value : fallback;
}
function normalizeLevel(value, fallback) {
    return types_1.PRIORITY_LEVELS.includes(value)
        ? value
        : fallback;
}
/**
 * Priority resolution order:
 * 1. rules mode / model unavailable -> deterministic rules
 * 2. a hard signal (security, data loss, crash, custom rule) -> rules win
 * 3. otherwise -> the model's suggestion, with the rule baseline recorded
 */
function resolvePriority(ruleResult, draft, providerName, warnings) {
    if (providerName === 'rules' || draft === null)
        return ruleResult;
    const suggested = normalizeLevel(draft.priority, ruleResult.level);
    if (ruleResult.hardSignal) {
        if (suggested !== ruleResult.level) {
            warnings.push(`模型建议 ${suggested}，但优先级规则命中硬信号，按配置保留 ${ruleResult.level}`);
        }
        return ruleResult;
    }
    if (suggested === ruleResult.level) {
        return {
            ...ruleResult,
            reason: `${ruleResult.reason} 模型判断一致：${draft.priorityReason}`,
        };
    }
    return {
        level: suggested,
        reason: `模型判定 ${suggested}：${draft.priorityReason}；规则基线为 ${ruleResult.level}（未命中硬信号），因此采用模型判定。`,
        matchedRules: [`模型建议 ${suggested}`, ...ruleResult.matchedRules],
        hardSignal: false,
    };
}
/** Run the complete triage pipeline for one issue. */
async function triageIssue(issue, recent, config, provider, now = new Date()) {
    const body = issue.body ?? '';
    const outcome = await provider.analyze({ title: issue.title, body });
    const warnings = [];
    const rulesClassification = (0, classify_1.classifyByRules)(issue.title, body, config);
    let classification;
    let draft = null;
    if (outcome.ok) {
        draft = outcome.draft;
        const type = normalizeType(draft.type, rulesClassification.type);
        classification = {
            type,
            confidence: clamp(Number.isFinite(draft.confidence) ? draft.confidence : 0.7, 0, 1),
            reason: draft.typeReason.trim() || rulesClassification.reason,
            source: provider.name === 'rules' ? 'rules' : 'llm',
        };
        if (provider.name !== 'rules' && type !== rulesClassification.type) {
            warnings.push(`模型判定为 ${type}，规则判定为 ${rulesClassification.type}；已采用模型判定。规则依据：${rulesClassification.reason}`);
        }
    }
    else {
        classification = rulesClassification;
        warnings.push(outcome.warning);
    }
    const rulePriority = (0, priority_1.prioritizeByRules)(issue.title, body, classification.type, config);
    const priority = resolvePriority(rulePriority, draft, provider.name, warnings);
    const quality = (0, quality_1.assessQuality)(issue.title, body, classification.type, config);
    const duplicates = (0, dedup_1.findDuplicates)(issue, recent, config, now);
    const labels = (0, labels_1.buildLabels)(classification, priority, quality, duplicates, config);
    const followUpComment = quality.needsFollowUp && config.quality.followUpEnabled
        ? (0, comment_1.renderFollowUpComment)(quality)
        : null;
    const core = {
        issue: {
            number: issue.number,
            title: issue.title,
            html_url: issue.html_url,
        },
        analyzedAt: now.toISOString(),
        provider: provider.name,
        classification,
        priority,
        labels,
        quality,
        duplicates,
        followUpComment,
        warnings,
    };
    return { ...core, summaryComment: (0, comment_1.renderSummaryComment)(core, config) };
}
//# sourceMappingURL=analyzer.js.map