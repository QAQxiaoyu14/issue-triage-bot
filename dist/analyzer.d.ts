import { type AnalysisProvider, type Config, type Issue, type RecentIssue, type TriageResult } from './types';
/** Run the complete triage pipeline for one issue. */
export declare function triageIssue(issue: Issue, recent: readonly RecentIssue[], config: Config, provider: AnalysisProvider, now?: Date): Promise<TriageResult>;
//# sourceMappingURL=analyzer.d.ts.map