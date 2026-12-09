"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConfigError = exports.DEFAULT_CONFIG = void 0;
exports.validateConfig = validateConfig;
exports.mergeConfig = mergeConfig;
exports.parseConfig = parseConfig;
exports.applyOverrides = applyOverrides;
exports.loadConfig = loadConfig;
const promises_1 = require("node:fs/promises");
const yaml_1 = require("yaml");
const types_1 = require("./types");
/** Full, runnable defaults. `config.default.yml` is kept in sync by a unit test. */
exports.DEFAULT_CONFIG = {
    version: 1,
    provider: 'rules',
    llm: {
        model: '',
        baseUrl: '',
        apiKeyEnv: '',
        timeoutMs: 20000,
        temperature: 0,
    },
    labels: {
        type: {
            bug: 'type: bug',
            feature: 'type: feature',
            docs: 'type: docs',
            question: 'type: question',
            chore: 'type: chore',
        },
        priority: {
            P0: 'priority: P0',
            P1: 'priority: P1',
            P2: 'priority: P2',
            P3: 'priority: P3',
        },
        extra: {
            needsReproduction: 'needs: reproduction',
            needsLogs: 'needs: logs',
            needsEnvironment: 'needs: environment',
            duplicate: 'possible duplicate',
        },
    },
    classification: {
        defaultType: 'question',
        keywords: { bug: [], feature: [], docs: [], question: [], chore: [] },
    },
    priority: {
        base: { bug: 'P2', feature: 'P3', docs: 'P3', question: 'P3', chore: 'P3' },
        rules: [],
    },
    quality: {
        minBodyLength: 80,
        requireReproFor: ['bug'],
        followUpEnabled: true,
    },
    dedup: {
        enabled: true,
        windowDays: 30,
        threshold: 0.65,
        maxResults: 3,
    },
    comment: {
        enabled: true,
        applyLabels: true,
        marker: '<!-- issue-triage-bot:v0.1.0 -->',
    },
};
class ConfigError extends Error {
    constructor(message) {
        super(`配置错误：${message}`);
        this.name = 'ConfigError';
    }
}
exports.ConfigError = ConfigError;
function isPlainObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function at(obj, key) {
    return isPlainObject(obj) ? obj[key] : undefined;
}
function asString(value, path, allowEmpty = false) {
    if (typeof value !== 'string') {
        throw new ConfigError(`${path} 必须是字符串，实际为 ${JSON.stringify(value)}`);
    }
    if (!allowEmpty && value.trim().length === 0) {
        throw new ConfigError(`${path} 不能为空`);
    }
    return value;
}
function asBoolean(value, path) {
    if (typeof value !== 'boolean') {
        throw new ConfigError(`${path} 必须是 true/false，实际为 ${JSON.stringify(value)}`);
    }
    return value;
}
function asNumber(value, path, min, max, integer = false) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new ConfigError(`${path} 必须是数字，实际为 ${JSON.stringify(value)}`);
    }
    if (integer && !Number.isInteger(value)) {
        throw new ConfigError(`${path} 必须是整数，实际为 ${value}`);
    }
    if (value < min || value > max) {
        throw new ConfigError(`${path} 必须在 ${min} 到 ${max} 之间，实际为 ${value}`);
    }
    return value;
}
function asEnum(value, path, allowed) {
    if (typeof value !== 'string' || !allowed.includes(value)) {
        throw new ConfigError(`${path} 必须是 ${allowed.join(' / ')} 之一，实际为 ${JSON.stringify(value)}`);
    }
    return value;
}
function asStringArray(value, path) {
    if (!Array.isArray(value)) {
        throw new ConfigError(`${path} 必须是数组，实际为 ${JSON.stringify(value)}`);
    }
    return value.map((item, index) => asString(item, `${path}[${index}]`));
}
function asTypeMap(value, path, convert) {
    if (!isPlainObject(value)) {
        throw new ConfigError(`${path} 必须是对象，实际为 ${JSON.stringify(value)}`);
    }
    const result = {};
    for (const type of types_1.ISSUE_TYPES) {
        result[type] = convert(at(value, type), `${path}.${type}`);
    }
    return result;
}
/** Validate an unknown value and return a fully typed, independent Config. */
function validateConfig(raw) {
    if (!isPlainObject(raw)) {
        throw new ConfigError('顶层必须是配置对象');
    }
    const version = asNumber(at(raw, 'version'), 'version', 1, 1, true);
    const provider = asEnum(at(raw, 'provider'), 'provider', types_1.PROVIDER_NAMES);
    const llmRaw = at(raw, 'llm');
    const llm = {
        model: asString(at(llmRaw, 'model'), 'llm.model', true),
        baseUrl: asString(at(llmRaw, 'baseUrl'), 'llm.baseUrl', true),
        apiKeyEnv: asString(at(llmRaw, 'apiKeyEnv'), 'llm.apiKeyEnv', true),
        timeoutMs: asNumber(at(llmRaw, 'timeoutMs'), 'llm.timeoutMs', 1000, 120000, true),
        temperature: asNumber(at(llmRaw, 'temperature'), 'llm.temperature', 0, 2),
    };
    const labelsRaw = at(raw, 'labels');
    const priorityLabelsRaw = at(labelsRaw, 'priority');
    if (!isPlainObject(priorityLabelsRaw)) {
        throw new ConfigError('labels.priority 必须是对象');
    }
    const priorityLabels = {};
    for (const level of types_1.PRIORITY_LEVELS) {
        priorityLabels[level] = asString(at(priorityLabelsRaw, level), `labels.priority.${level}`);
    }
    const extraRaw = at(labelsRaw, 'extra');
    const labels = {
        type: asTypeMap(at(labelsRaw, 'type'), 'labels.type', (v, p) => asString(v, p)),
        priority: priorityLabels,
        extra: {
            needsReproduction: asString(at(extraRaw, 'needsReproduction'), 'labels.extra.needsReproduction'),
            needsLogs: asString(at(extraRaw, 'needsLogs'), 'labels.extra.needsLogs'),
            needsEnvironment: asString(at(extraRaw, 'needsEnvironment'), 'labels.extra.needsEnvironment'),
            duplicate: asString(at(extraRaw, 'duplicate'), 'labels.extra.duplicate'),
        },
    };
    const classificationRaw = at(raw, 'classification');
    const classification = {
        defaultType: asEnum(at(classificationRaw, 'defaultType'), 'classification.defaultType', types_1.ISSUE_TYPES),
        keywords: asTypeMap(at(classificationRaw, 'keywords'), 'classification.keywords', (v, p) => asStringArray(v, p)),
    };
    const priorityRaw = at(raw, 'priority');
    const rulesRaw = at(priorityRaw, 'rules');
    if (!Array.isArray(rulesRaw)) {
        throw new ConfigError('priority.rules 必须是数组');
    }
    const rules = rulesRaw.map((rule, index) => {
        const path = `priority.rules[${index}]`;
        if (!isPlainObject(rule))
            throw new ConfigError(`${path} 必须是对象`);
        const keywords = asStringArray(at(rule, 'keywords'), `${path}.keywords`);
        if (keywords.length === 0)
            throw new ConfigError(`${path}.keywords 至少要有一个关键词`);
        return {
            level: asEnum(at(rule, 'level'), `${path}.level`, types_1.PRIORITY_LEVELS),
            keywords,
            reason: asString(at(rule, 'reason'), `${path}.reason`),
        };
    });
    const priority = {
        base: asTypeMap(at(priorityRaw, 'base'), 'priority.base', (v, p) => asEnum(v, p, types_1.PRIORITY_LEVELS)),
        rules,
    };
    const qualityRaw = at(raw, 'quality');
    const requireReproFor = asStringArray(at(qualityRaw, 'requireReproFor'), 'quality.requireReproFor')
        .map((item, index) => asEnum(item, `quality.requireReproFor[${index}]`, types_1.ISSUE_TYPES));
    const quality = {
        minBodyLength: asNumber(at(qualityRaw, 'minBodyLength'), 'quality.minBodyLength', 0, 100000, true),
        requireReproFor,
        followUpEnabled: asBoolean(at(qualityRaw, 'followUpEnabled'), 'quality.followUpEnabled'),
    };
    const dedupRaw = at(raw, 'dedup');
    const dedup = {
        enabled: asBoolean(at(dedupRaw, 'enabled'), 'dedup.enabled'),
        windowDays: asNumber(at(dedupRaw, 'windowDays'), 'dedup.windowDays', 1, 3650, true),
        threshold: asNumber(at(dedupRaw, 'threshold'), 'dedup.threshold', 0, 1),
        maxResults: asNumber(at(dedupRaw, 'maxResults'), 'dedup.maxResults', 0, 50, true),
    };
    const commentRaw = at(raw, 'comment');
    const marker = asString(at(commentRaw, 'marker'), 'comment.marker');
    if (!marker.includes('<!--')) {
        throw new ConfigError('comment.marker 必须是 HTML 注释，才能用于幂等更新评论');
    }
    const comment = {
        enabled: asBoolean(at(commentRaw, 'enabled'), 'comment.enabled'),
        applyLabels: asBoolean(at(commentRaw, 'applyLabels'), 'comment.applyLabels'),
        marker,
    };
    return {
        version,
        provider,
        llm,
        labels,
        classification,
        priority,
        quality,
        dedup,
        comment,
    };
}
/** Deep-merge a partial user config onto defaults, rejecting unknown keys. */
function mergeConfig(patch, base = exports.DEFAULT_CONFIG) {
    if (patch === undefined)
        return validateConfig(base);
    if (!isPlainObject(patch)) {
        throw new ConfigError('用户配置顶层必须是对象');
    }
    const merge = (current, override, path) => {
        if (override === undefined)
            return current;
        if (isPlainObject(current) && isPlainObject(override)) {
            const result = { ...current };
            for (const [key, value] of Object.entries(override)) {
                const childPath = path ? `${path}.${key}` : key;
                if (!Object.prototype.hasOwnProperty.call(current, key)) {
                    throw new ConfigError(`未知配置项 ${childPath}（请检查拼写）`);
                }
                result[key] = merge(current[key], value, childPath);
            }
            return result;
        }
        return override;
    };
    return validateConfig(merge(structuredClone(base), patch, ''));
}
/** Parse YAML (JSON is valid YAML too) into a validated Config. */
function parseConfig(source) {
    let parsed;
    try {
        parsed = (0, yaml_1.parse)(source);
    }
    catch (error) {
        throw new ConfigError(`YAML 解析失败：${error.message}`);
    }
    if (parsed === null || parsed === undefined) {
        throw new ConfigError('配置文件为空');
    }
    return mergeConfig(parsed);
}
function applyOverrides(config, overrides) {
    const next = structuredClone(config);
    if (overrides.provider !== undefined) {
        next.provider = asEnum(overrides.provider, 'provider', types_1.PROVIDER_NAMES);
    }
    if (overrides.model !== undefined)
        next.llm.model = overrides.model;
    if (overrides.baseUrl !== undefined)
        next.llm.baseUrl = overrides.baseUrl;
    if (overrides.apiKeyEnv !== undefined)
        next.llm.apiKeyEnv = overrides.apiKeyEnv;
    if (overrides.windowDays !== undefined) {
        next.dedup.windowDays = asNumber(overrides.windowDays, 'windowDays', 1, 3650, true);
    }
    if (overrides.threshold !== undefined) {
        next.dedup.threshold = asNumber(overrides.threshold, 'threshold', 0, 1);
    }
    return validateConfig(next);
}
async function loadConfig(filePath, overrides = {}) {
    const config = filePath ? parseConfig(await (0, promises_1.readFile)(filePath, 'utf8')) : validateConfig(exports.DEFAULT_CONFIG);
    return applyOverrides(config, overrides);
}
//# sourceMappingURL=config.js.map