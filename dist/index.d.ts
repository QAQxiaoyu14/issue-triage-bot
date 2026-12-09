/** Public library API. The CLI and the GitHub Action are thin wrappers over it. */
export * from './types';
export { VERSION } from './version';
export { DEFAULT_CONFIG, ConfigError, loadConfig, parseConfig, mergeConfig, validateConfig, applyOverrides, } from './config';
export type { ConfigOverrides } from './config';
export { triageIssue } from './analyzer';
export { classifyByRules, BUILTIN_KEYWORDS, containsKeyword } from './classify';
export { prioritizeByRules, BUILTIN_PRIORITY_RULES } from './priority';
export { assessQuality, hasReproduction, hasEnvironment, hasLogs } from './quality';
export { findDuplicates } from './dedup';
export { buildLabels } from './labels';
export { renderFollowUpComment, renderSummaryComment } from './comment';
export type { TriageCore } from './comment';
export { normalizeText, compactText, tokenize, wordCount, titleSimilarity, diceCoefficient, jaccard, lcsRatio, truncate, } from './text';
export { createProvider, createRulesProvider, createLLMProvider, LLM_PRESETS } from './providers';
export { parseDraft } from './providers/llm';
export type { LLMPreset, LLMPresetName } from './providers/llm';
export { GitHubClient, GitHubApiError } from './github';
export type { GitHubClientOptions, GitHubComment, UpsertResult, UpsertAction } from './github';
export { parseIssue, parseRecentIssue, parseRecentIssues, loadLocalInput, InputError } from './io';
//# sourceMappingURL=index.d.ts.map