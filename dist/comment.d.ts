import type { Config, QualityResult, TriageResult } from './types';
export type TriageCore = Omit<TriageResult, 'summaryComment'>;
/** Polite, actionable checklist for issues that are missing context. */
export declare function renderFollowUpComment(quality: QualityResult): string;
/**
 * The single sticky comment posted by the GitHub Action. It starts with the
 * configured HTML marker so the action can find and PATCH it later instead of
 * posting a new comment on every run.
 */
export declare function renderSummaryComment(core: TriageCore, config: Config): string;
//# sourceMappingURL=comment.d.ts.map