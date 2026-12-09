"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildLabels = buildLabels;
/** Build the full label set from the deterministic parts of the result. */
function buildLabels(classification, priority, quality, duplicates, config) {
    const labels = [
        config.labels.type[classification.type],
        config.labels.priority[priority.level],
    ];
    if (quality.missingReproduction)
        labels.push(config.labels.extra.needsReproduction);
    if (quality.missingLogs)
        labels.push(config.labels.extra.needsLogs);
    if (quality.missingEnvironment)
        labels.push(config.labels.extra.needsEnvironment);
    if (duplicates.length > 0)
        labels.push(config.labels.extra.duplicate);
    return [...new Set(labels)];
}
//# sourceMappingURL=labels.js.map