import type { Issue, RecentIssue } from './types';
export declare class InputError extends Error {
    constructor(message: string);
}
/** Validate and normalise an issue from a local file or the GitHub API. */
export declare function parseIssue(value: unknown, label?: string): Issue;
export declare function parseRecentIssue(value: unknown, label: string): RecentIssue;
export declare function parseRecentIssues(value: unknown): RecentIssue[];
/**
 * `--input` accepts either a bare issue object or a bundle
 * `{ "issue": {...}, "recentIssues": [...] }`; `--recent` overrides the bundle.
 */
export declare function loadLocalInput(inputPath: string, recentPath?: string): Promise<{
    issue: Issue;
    recent: RecentIssue[];
}>;
//# sourceMappingURL=io.d.ts.map