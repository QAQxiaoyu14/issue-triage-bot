/**
 * Shared domain types for issue-triage-bot.
 *
 * The whole pipeline is built around one input shape (Issue) and one output
 * shape (TriageResult). Keeping them in a single module makes the CLI, the
 * GitHub Action and the library entry point interchangeable.
 */
export declare const ISSUE_TYPES: readonly ["bug", "feature", "docs", "question", "chore"];
export type IssueType = (typeof ISSUE_TYPES)[number];
export declare const PRIORITY_LEVELS: readonly ["P0", "P1", "P2", "P3"];
export type PriorityLevel = (typeof PRIORITY_LEVELS)[number];
export declare const PROVIDER_NAMES: readonly ["rules", "openai", "deepseek", "grok", "ollama"];
export type ProviderName = (typeof PROVIDER_NAMES)[number];
export interface Issue {
    number: number;
    title: string;
    body: string | null;
    html_url: string;
    created_at: string;
    state?: 'open' | 'closed';
    user?: {
        login?: string;
    };
    labels?: Array<string | {
        name?: string;
    }>;
    /** Present on GitHub "issues" API responses that are actually pull requests. */
    pull_request?: unknown;
}
export interface RecentIssue {
    number: number;
    title: string;
    html_url: string;
    created_at: string;
    state?: 'open' | 'closed';
    pull_request?: unknown;
}
export interface PriorityRule {
    level: PriorityLevel;
    keywords: string[];
    reason: string;
}
export interface Config {
    version: number;
    provider: ProviderName;
    llm: {
        model: string;
        baseUrl: string;
        apiKeyEnv: string;
        timeoutMs: number;
        temperature: number;
    };
    labels: {
        type: Record<IssueType, string>;
        priority: Record<PriorityLevel, string>;
        extra: {
            needsReproduction: string;
            needsLogs: string;
            needsEnvironment: string;
            duplicate: string;
        };
    };
    classification: {
        defaultType: IssueType;
        keywords: Record<IssueType, string[]>;
    };
    priority: {
        base: Record<IssueType, PriorityLevel>;
        rules: PriorityRule[];
    };
    quality: {
        minBodyLength: number;
        requireReproFor: IssueType[];
        followUpEnabled: boolean;
    };
    dedup: {
        enabled: boolean;
        windowDays: number;
        threshold: number;
        maxResults: number;
    };
    comment: {
        enabled: boolean;
        applyLabels: boolean;
        marker: string;
    };
}
export interface ClassificationResult {
    type: IssueType;
    confidence: number;
    reason: string;
    source: 'rules' | 'llm';
}
export interface PriorityResult {
    level: PriorityLevel;
    reason: string;
    matchedRules: string[];
    /** Hard signals (security, data loss, crashes, user-defined rules) must win
     * over a model suggestion so that custom priority rules stay authoritative. */
    hardSignal: boolean;
}
export interface QualityResult {
    tooVague: boolean;
    missingReproduction: boolean;
    missingEnvironment: boolean;
    missingLogs: boolean;
    needsFollowUp: boolean;
    notes: string[];
}
export interface DuplicateMatch {
    number: number;
    title: string;
    html_url: string;
    created_at: string;
    score: number;
}
export interface TriageResult {
    issue: {
        number: number;
        title: string;
        html_url: string;
    };
    analyzedAt: string;
    provider: ProviderName;
    classification: ClassificationResult;
    priority: PriorityResult;
    labels: string[];
    quality: QualityResult;
    duplicates: DuplicateMatch[];
    followUpComment: string | null;
    summaryComment: string;
    warnings: string[];
}
/** What an analysis provider produces. The rules provider is always usable. */
export interface AnalysisDraft {
    type: IssueType;
    priority: PriorityLevel;
    confidence: number;
    typeReason: string;
    priorityReason: string;
}
export type ProviderOutcome = {
    ok: true;
    draft: AnalysisDraft;
} | {
    ok: false;
    warning: string;
};
export interface AnalysisProvider {
    readonly name: ProviderName;
    analyze(input: {
        title: string;
        body: string;
    }): Promise<ProviderOutcome>;
}
//# sourceMappingURL=types.d.ts.map