import type { ClassificationResult, Config, DuplicateMatch, PriorityResult, QualityResult } from './types';

/** Build the full label set from the deterministic parts of the result. */
export function buildLabels(
  classification: ClassificationResult,
  priority: PriorityResult,
  quality: QualityResult,
  duplicates: readonly DuplicateMatch[],
  config: Config,
): string[] {
  const labels = [
    config.labels.type[classification.type],
    config.labels.priority[priority.level],
  ];
  if (quality.missingReproduction) labels.push(config.labels.extra.needsReproduction);
  if (quality.missingLogs) labels.push(config.labels.extra.needsLogs);
  if (quality.missingEnvironment) labels.push(config.labels.extra.needsEnvironment);
  if (duplicates.length > 0) labels.push(config.labels.extra.duplicate);
  return [...new Set(labels)];
}
