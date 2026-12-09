"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.InputError = exports.loadLocalInput = exports.parseRecentIssues = exports.parseRecentIssue = exports.parseIssue = exports.GitHubApiError = exports.GitHubClient = exports.parseDraft = exports.LLM_PRESETS = exports.createLLMProvider = exports.createRulesProvider = exports.createProvider = exports.truncate = exports.lcsRatio = exports.jaccard = exports.diceCoefficient = exports.titleSimilarity = exports.wordCount = exports.tokenize = exports.compactText = exports.normalizeText = exports.renderSummaryComment = exports.renderFollowUpComment = exports.buildLabels = exports.findDuplicates = exports.hasLogs = exports.hasEnvironment = exports.hasReproduction = exports.assessQuality = exports.BUILTIN_PRIORITY_RULES = exports.prioritizeByRules = exports.containsKeyword = exports.BUILTIN_KEYWORDS = exports.classifyByRules = exports.triageIssue = exports.applyOverrides = exports.validateConfig = exports.mergeConfig = exports.parseConfig = exports.loadConfig = exports.ConfigError = exports.DEFAULT_CONFIG = exports.VERSION = void 0;
/** Public library API. The CLI and the GitHub Action are thin wrappers over it. */
__exportStar(require("./types"), exports);
var version_1 = require("./version");
Object.defineProperty(exports, "VERSION", { enumerable: true, get: function () { return version_1.VERSION; } });
var config_1 = require("./config");
Object.defineProperty(exports, "DEFAULT_CONFIG", { enumerable: true, get: function () { return config_1.DEFAULT_CONFIG; } });
Object.defineProperty(exports, "ConfigError", { enumerable: true, get: function () { return config_1.ConfigError; } });
Object.defineProperty(exports, "loadConfig", { enumerable: true, get: function () { return config_1.loadConfig; } });
Object.defineProperty(exports, "parseConfig", { enumerable: true, get: function () { return config_1.parseConfig; } });
Object.defineProperty(exports, "mergeConfig", { enumerable: true, get: function () { return config_1.mergeConfig; } });
Object.defineProperty(exports, "validateConfig", { enumerable: true, get: function () { return config_1.validateConfig; } });
Object.defineProperty(exports, "applyOverrides", { enumerable: true, get: function () { return config_1.applyOverrides; } });
var analyzer_1 = require("./analyzer");
Object.defineProperty(exports, "triageIssue", { enumerable: true, get: function () { return analyzer_1.triageIssue; } });
var classify_1 = require("./classify");
Object.defineProperty(exports, "classifyByRules", { enumerable: true, get: function () { return classify_1.classifyByRules; } });
Object.defineProperty(exports, "BUILTIN_KEYWORDS", { enumerable: true, get: function () { return classify_1.BUILTIN_KEYWORDS; } });
Object.defineProperty(exports, "containsKeyword", { enumerable: true, get: function () { return classify_1.containsKeyword; } });
var priority_1 = require("./priority");
Object.defineProperty(exports, "prioritizeByRules", { enumerable: true, get: function () { return priority_1.prioritizeByRules; } });
Object.defineProperty(exports, "BUILTIN_PRIORITY_RULES", { enumerable: true, get: function () { return priority_1.BUILTIN_PRIORITY_RULES; } });
var quality_1 = require("./quality");
Object.defineProperty(exports, "assessQuality", { enumerable: true, get: function () { return quality_1.assessQuality; } });
Object.defineProperty(exports, "hasReproduction", { enumerable: true, get: function () { return quality_1.hasReproduction; } });
Object.defineProperty(exports, "hasEnvironment", { enumerable: true, get: function () { return quality_1.hasEnvironment; } });
Object.defineProperty(exports, "hasLogs", { enumerable: true, get: function () { return quality_1.hasLogs; } });
var dedup_1 = require("./dedup");
Object.defineProperty(exports, "findDuplicates", { enumerable: true, get: function () { return dedup_1.findDuplicates; } });
var labels_1 = require("./labels");
Object.defineProperty(exports, "buildLabels", { enumerable: true, get: function () { return labels_1.buildLabels; } });
var comment_1 = require("./comment");
Object.defineProperty(exports, "renderFollowUpComment", { enumerable: true, get: function () { return comment_1.renderFollowUpComment; } });
Object.defineProperty(exports, "renderSummaryComment", { enumerable: true, get: function () { return comment_1.renderSummaryComment; } });
var text_1 = require("./text");
Object.defineProperty(exports, "normalizeText", { enumerable: true, get: function () { return text_1.normalizeText; } });
Object.defineProperty(exports, "compactText", { enumerable: true, get: function () { return text_1.compactText; } });
Object.defineProperty(exports, "tokenize", { enumerable: true, get: function () { return text_1.tokenize; } });
Object.defineProperty(exports, "wordCount", { enumerable: true, get: function () { return text_1.wordCount; } });
Object.defineProperty(exports, "titleSimilarity", { enumerable: true, get: function () { return text_1.titleSimilarity; } });
Object.defineProperty(exports, "diceCoefficient", { enumerable: true, get: function () { return text_1.diceCoefficient; } });
Object.defineProperty(exports, "jaccard", { enumerable: true, get: function () { return text_1.jaccard; } });
Object.defineProperty(exports, "lcsRatio", { enumerable: true, get: function () { return text_1.lcsRatio; } });
Object.defineProperty(exports, "truncate", { enumerable: true, get: function () { return text_1.truncate; } });
var providers_1 = require("./providers");
Object.defineProperty(exports, "createProvider", { enumerable: true, get: function () { return providers_1.createProvider; } });
Object.defineProperty(exports, "createRulesProvider", { enumerable: true, get: function () { return providers_1.createRulesProvider; } });
Object.defineProperty(exports, "createLLMProvider", { enumerable: true, get: function () { return providers_1.createLLMProvider; } });
Object.defineProperty(exports, "LLM_PRESETS", { enumerable: true, get: function () { return providers_1.LLM_PRESETS; } });
var llm_1 = require("./providers/llm");
Object.defineProperty(exports, "parseDraft", { enumerable: true, get: function () { return llm_1.parseDraft; } });
var github_1 = require("./github");
Object.defineProperty(exports, "GitHubClient", { enumerable: true, get: function () { return github_1.GitHubClient; } });
Object.defineProperty(exports, "GitHubApiError", { enumerable: true, get: function () { return github_1.GitHubApiError; } });
var io_1 = require("./io");
Object.defineProperty(exports, "parseIssue", { enumerable: true, get: function () { return io_1.parseIssue; } });
Object.defineProperty(exports, "parseRecentIssue", { enumerable: true, get: function () { return io_1.parseRecentIssue; } });
Object.defineProperty(exports, "parseRecentIssues", { enumerable: true, get: function () { return io_1.parseRecentIssues; } });
Object.defineProperty(exports, "loadLocalInput", { enumerable: true, get: function () { return io_1.loadLocalInput; } });
Object.defineProperty(exports, "InputError", { enumerable: true, get: function () { return io_1.InputError; } });
//# sourceMappingURL=index.js.map