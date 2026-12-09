import type { Config, IssueType, QualityResult } from './types';
/** Does the text describe a reproducible sequence? */
export declare function hasReproduction(text: string): boolean;
/** Does the text mention OS / runtime / library versions? */
export declare function hasEnvironment(text: string): boolean;
/** Does the text include a log block or an error signature? */
export declare function hasLogs(text: string): boolean;
/**
 * Check whether an issue is actionable. Reproduction / environment / logs are
 * only required for the types listed in `quality.requireReproFor` (bug by
 * default) — asking a feature request for a stack trace would be noise.
 */
export declare function assessQuality(title: string, body: string, type: IssueType, config: Config): QualityResult;
//# sourceMappingURL=quality.d.ts.map