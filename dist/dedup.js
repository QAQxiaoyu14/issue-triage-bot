"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.findDuplicates = findDuplicates;
const text_1 = require("./text");
const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * Compare the new issue against recent issues by blended title similarity.
 * Only issues inside `dedup.windowDays` are considered, so an old, identical
 * title does not produce a stale duplicate warning.
 */
function findDuplicates(issue, recent, config, now = new Date()) {
    if (!config.dedup.enabled || config.dedup.maxResults === 0)
        return [];
    const cutoff = now.getTime() - config.dedup.windowDays * DAY_MS;
    const horizon = now.getTime() + DAY_MS;
    const matches = [];
    for (const candidate of recent) {
        if (candidate.number === issue.number || candidate.pull_request)
            continue;
        const createdAt = Date.parse(candidate.created_at);
        if (!Number.isFinite(createdAt) || createdAt < cutoff || createdAt > horizon)
            continue;
        const score = (0, text_1.titleSimilarity)(issue.title, candidate.title);
        if (score < config.dedup.threshold)
            continue;
        matches.push({
            number: candidate.number,
            title: candidate.title,
            html_url: candidate.html_url,
            created_at: candidate.created_at,
            score,
        });
    }
    matches.sort((a, b) => b.score - a.score || a.number - b.number);
    return matches.slice(0, config.dedup.maxResults);
}
//# sourceMappingURL=dedup.js.map