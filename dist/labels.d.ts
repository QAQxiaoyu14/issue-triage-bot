import type { ClassificationResult, Config, DuplicateMatch, PriorityResult, QualityResult } from './types';
/** Build the full label set from the deterministic parts of the result. */
export declare function buildLabels(classification: ClassificationResult, priority: PriorityResult, quality: QualityResult, duplicates: readonly DuplicateMatch[], config: Config): string[];
//# sourceMappingURL=labels.d.ts.map