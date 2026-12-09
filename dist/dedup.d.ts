import type { Config, DuplicateMatch, Issue, RecentIssue } from './types';
/**
 * Compare the new issue against recent issues by blended title similarity.
 * Only issues inside `dedup.windowDays` are considered, so an old, identical
 * title does not produce a stale duplicate warning.
 */
export declare function findDuplicates(issue: Issue, recent: readonly RecentIssue[], config: Config, now?: Date): DuplicateMatch[];
//# sourceMappingURL=dedup.d.ts.map