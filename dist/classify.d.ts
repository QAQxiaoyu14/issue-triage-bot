import { type ClassificationResult, type Config, type IssueType } from './types';
/**
 * Built-in classification vocabulary. User keywords from
 * `classification.keywords` are appended (not replaced), so a project can
 * teach the bot its own jargon without losing the defaults.
 */
export declare const BUILTIN_KEYWORDS: Record<IssueType, string[]>;
/** Word-boundary match for latin phrases, substring match for CJK phrases. */
export declare function containsKeyword(normalizedText: string, keyword: string): boolean;
/** Deterministic, offline classification. No API key required. */
export declare function classifyByRules(title: string, body: string, config: Config): ClassificationResult;
//# sourceMappingURL=classify.d.ts.map