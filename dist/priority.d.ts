import { type Config, type IssueType, type PriorityLevel, type PriorityResult, type PriorityRule } from './types';
export interface BuiltinPriorityRule extends PriorityRule {
    /** Hard signals cannot be overridden by an LLM suggestion. */
    hard: boolean;
}
export declare const BUILTIN_PRIORITY_RULES: BuiltinPriorityRule[];
/** Deterministic priority engine; custom rules from config always take precedence. */
export declare function prioritizeByRules(title: string, body: string, type: IssueType, config: Config): PriorityResult;
export declare function isMoreSevere(a: PriorityLevel, b: PriorityLevel): boolean;
export declare function isValidPriorityLevel(value: unknown): value is PriorityLevel;
//# sourceMappingURL=priority.d.ts.map