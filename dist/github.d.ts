import type { Issue, RecentIssue } from './types';
export interface GitHubComment {
    id: number;
    body: string;
    created_at: string;
    html_url?: string;
}
export type UpsertAction = 'created' | 'updated' | 'skipped';
export interface UpsertResult {
    action: UpsertAction;
    commentId: number;
    removedDuplicates: number;
}
export interface GitHubClientOptions {
    owner: string;
    repo: string;
    token?: string;
    /** Defaults to GITHUB_API_URL (GitHub Actions provides it) or api.github.com. */
    apiUrl?: string;
}
export declare class GitHubApiError extends Error {
    constructor(method: string, url: string, status: number, detail: string);
}
/** Minimal GitHub REST client built on the platform fetch (no SDK needed). */
export declare class GitHubClient {
    private readonly baseUrl;
    private readonly token;
    private readonly repoPath;
    constructor(options: GitHubClientOptions);
    private request;
    getIssue(number: number): Promise<Issue>;
    /**
     * GitHub's `since` filters on updated_at, so this may also return older
     * issues that were updated recently. findDuplicates() filters on created_at.
     */
    listRecentIssues(since: Date, maxPages?: number): Promise<RecentIssue[]>;
    listComments(issueNumber: number, maxPages?: number): Promise<GitHubComment[]>;
    createComment(issueNumber: number, body: string): Promise<GitHubComment>;
    updateComment(commentId: number, body: string): Promise<GitHubComment>;
    deleteComment(commentId: number): Promise<void>;
    addLabels(issueNumber: number, labels: readonly string[]): Promise<void>;
    /**
     * Keep exactly one bot comment per issue: update the oldest matching comment,
     * delete any historical duplicates, and skip the API call when unchanged.
     */
    upsertSingleComment(issueNumber: number, marker: string, body: string): Promise<UpsertResult>;
}
//# sourceMappingURL=github.d.ts.map