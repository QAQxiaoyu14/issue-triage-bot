import type { Issue, RecentIssue } from './types';
import { parseIssue, parseRecentIssues } from './io';
import { VERSION } from './version';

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

export class GitHubApiError extends Error {
  constructor(method: string, url: string, status: number, detail: string) {
    super(`GitHub API ${method} ${url} 返回 HTTP ${status}：${detail.slice(0, 300)}`);
    this.name = 'GitHubApiError';
  }
}

/** Minimal GitHub REST client built on the platform fetch (no SDK needed). */
export class GitHubClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly repoPath: string;

  constructor(options: GitHubClientOptions) {
    this.baseUrl = (
      options.apiUrl ??
      process.env.GITHUB_API_URL ??
      'https://api.github.com'
    ).replace(/\/+$/, '');
    this.token = options.token ?? '';
    this.repoPath = `/repos/${encodeURIComponent(options.owner)}/${encodeURIComponent(options.repo)}`;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const response = await fetch(url, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': `issue-triage-bot/${VERSION}`,
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) {
      throw new GitHubApiError(method, path, response.status, await response.text());
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  async getIssue(number: number): Promise<Issue> {
    const raw = await this.request<unknown>('GET', `${this.repoPath}/issues/${number}`);
    return parseIssue(raw, `issues/${number}`);
  }

  /**
   * GitHub's `since` filters on updated_at, so this may also return older
   * issues that were updated recently. findDuplicates() filters on created_at.
   */
  async listRecentIssues(since: Date, maxPages = 3): Promise<RecentIssue[]> {
    const query = new URLSearchParams({
      state: 'all',
      sort: 'created',
      direction: 'desc',
      per_page: '100',
      since: since.toISOString(),
    });
    const collected: RecentIssue[] = [];
    for (let page = 1; page <= maxPages; page += 1) {
      query.set('page', String(page));
      const raw = await this.request<unknown>('GET', `${this.repoPath}/issues?${query.toString()}`);
      const pageIssues = parseRecentIssues(raw);
      collected.push(...pageIssues);
      if (pageIssues.length < 100) break;
    }
    return collected;
  }

  async listComments(issueNumber: number, maxPages = 3): Promise<GitHubComment[]> {
    const result: GitHubComment[] = [];
    for (let page = 1; page <= maxPages; page += 1) {
      const raw = await this.request<unknown>(
        'GET',
        `${this.repoPath}/issues/${issueNumber}/comments?per_page=100&page=${page}`,
      );
      if (!Array.isArray(raw)) {
        throw new GitHubApiError('GET', 'comments', 200, '响应不是数组');
      }
      const comments = raw.filter((item): item is GitHubComment => {
        if (!item || typeof item !== 'object') return false;
        const record = item as Record<string, unknown>;
        return (
          typeof record.id === 'number' &&
          typeof record.body === 'string' &&
          typeof record.created_at === 'string'
        );
      });
      result.push(...comments);
      if (raw.length < 100) break;
    }
    return result;
  }

  async createComment(issueNumber: number, body: string): Promise<GitHubComment> {
    return this.request<GitHubComment>(
      'POST',
      `${this.repoPath}/issues/${issueNumber}/comments`,
      { body },
    );
  }

  async updateComment(commentId: number, body: string): Promise<GitHubComment> {
    return this.request<GitHubComment>(
      'PATCH',
      `${this.repoPath}/issues/comments/${commentId}`,
      { body },
    );
  }

  async deleteComment(commentId: number): Promise<void> {
    await this.request<void>('DELETE', `${this.repoPath}/issues/comments/${commentId}`);
  }

  async addLabels(issueNumber: number, labels: readonly string[]): Promise<void> {
    if (labels.length === 0) return;
    await this.request<unknown>(
      'POST',
      `${this.repoPath}/issues/${issueNumber}/labels`,
      { labels: [...labels] },
    );
  }

  /**
   * Keep exactly one bot comment per issue: update the oldest matching comment,
   * delete any historical duplicates, and skip the API call when unchanged.
   */
  async upsertSingleComment(
    issueNumber: number,
    marker: string,
    body: string,
  ): Promise<UpsertResult> {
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
