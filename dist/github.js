"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GitHubClient = exports.GitHubApiError = void 0;
const io_1 = require("./io");
const version_1 = require("./version");
class GitHubApiError extends Error {
    constructor(method, url, status, detail) {
        super(`GitHub API ${method} ${url} 返回 HTTP ${status}：${detail.slice(0, 300)}`);
        this.name = 'GitHubApiError';
    }
}
exports.GitHubApiError = GitHubApiError;
/** Minimal GitHub REST client built on the platform fetch (no SDK needed). */
class GitHubClient {
    baseUrl;
    token;
    repoPath;
    constructor(options) {
        this.baseUrl = (options.apiUrl ??
            process.env.GITHUB_API_URL ??
            'https://api.github.com').replace(/\/+$/, '');
        this.token = options.token ?? '';
        this.repoPath = `/repos/${encodeURIComponent(options.owner)}/${encodeURIComponent(options.repo)}`;
    }
    async request(method, path, body) {
        const url = `${this.baseUrl}${path}`;
        const response = await fetch(url, {
            method,
            headers: {
                Accept: 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2022-11-28',
                'User-Agent': `issue-triage-bot/${version_1.VERSION}`,
                ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
                ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
            },
            ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        });
        if (!response.ok) {
            throw new GitHubApiError(method, path, response.status, await response.text());
        }
        if (response.status === 204)
            return undefined;
        return (await response.json());
    }
    async getIssue(number) {
        const raw = await this.request('GET', `${this.repoPath}/issues/${number}`);
        return (0, io_1.parseIssue)(raw, `issues/${number}`);
    }
    /**
     * GitHub's `since` filters on updated_at, so this may also return older
     * issues that were updated recently. findDuplicates() filters on created_at.
     */
    async listRecentIssues(since, maxPages = 3) {
        const query = new URLSearchParams({
            state: 'all',
            sort: 'created',
            direction: 'desc',
            per_page: '100',
            since: since.toISOString(),
        });
        const collected = [];
        for (let page = 1; page <= maxPages; page += 1) {
            query.set('page', String(page));
            const raw = await this.request('GET', `${this.repoPath}/issues?${query.toString()}`);
            const pageIssues = (0, io_1.parseRecentIssues)(raw);
            collected.push(...pageIssues);
            if (pageIssues.length < 100)
                break;
        }
        return collected;
    }
    async listComments(issueNumber, maxPages = 3) {
        const result = [];
        for (let page = 1; page <= maxPages; page += 1) {
            const raw = await this.request('GET', `${this.repoPath}/issues/${issueNumber}/comments?per_page=100&page=${page}`);
            if (!Array.isArray(raw)) {
                throw new GitHubApiError('GET', 'comments', 200, '响应不是数组');
            }
            const comments = raw.filter((item) => {
                if (!item || typeof item !== 'object')
                    return false;
                const record = item;
                return (typeof record.id === 'number' &&
                    typeof record.body === 'string' &&
                    typeof record.created_at === 'string');
            });
            result.push(...comments);
            if (raw.length < 100)
                break;
        }
        return result;
    }
    async createComment(issueNumber, body) {
        return this.request('POST', `${this.repoPath}/issues/${issueNumber}/comments`, { body });
    }
    async updateComment(commentId, body) {
        return this.request('PATCH', `${this.repoPath}/issues/comments/${commentId}`, { body });
    }
    async deleteComment(commentId) {
        await this.request('DELETE', `${this.repoPath}/issues/comments/${commentId}`);
    }
    async addLabels(issueNumber, labels) {
        if (labels.length === 0)
            return;
        await this.request('POST', `${this.repoPath}/issues/${issueNumber}/labels`, { labels: [...labels] });
    }
    /**
     * Keep exactly one bot comment per issue: update the oldest matching comment,
     * delete any historical duplicates, and skip the API call when unchanged.
     */
    async upsertSingleComment(issueNumber, marker, body) {
        const owned = (await this.listComments(issueNumber))
            .filter((comment) => comment.body.includes(marker))
            .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
        const [primary, ...duplicates] = owned;
        for (const duplicate of duplicates) {
            await this.deleteComment(duplicate.id);
        }
        if (primary) {
            if (primary.body.trim() === body.trim()) {
                return {
                    action: 'skipped',
                    commentId: primary.id,
                    removedDuplicates: duplicates.length,
                };
            }
            await this.updateComment(primary.id, body);
            return {
                action: 'updated',
                commentId: primary.id,
                removedDuplicates: duplicates.length,
            };
        }
        const created = await this.createComment(issueNumber, body);
        return { action: 'created', commentId: created.id, removedDuplicates: 0 };
    }
}
exports.GitHubClient = GitHubClient;
//# sourceMappingURL=github.js.map