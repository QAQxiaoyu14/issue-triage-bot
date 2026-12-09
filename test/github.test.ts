import { afterEach, describe, expect, it, vi } from 'vitest';
import { GitHubApiError, GitHubClient } from '../src/github';

afterEach(() => vi.unstubAllGlobals());

interface Call {
  method: string;
  path: string;
  body: unknown;
}

function stubApi(handler: (call: Call) => { status: number; payload?: unknown }): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET';
      const path = new URL(url).pathname;
      const body = init.body ? (JSON.parse(String(init.body)) as unknown) : undefined;
      const call: Call = { method, path, body };
      calls.push(call);
      const result = handler(call);
      return new Response(
        result.payload === undefined ? null : JSON.stringify(result.payload),
        { status: result.status, headers: { 'Content-Type': 'application/json' } },
      );
    }),
  );
  return calls;
}

const makeClient = () =>
  new GitHubClient({
    owner: 'acme',
    repo: 'report-kit',
    token: 'smoke-token',
    apiUrl: 'https://api.github.com',
  });

const marker = '<!-- issue-triage-bot:v0.1.0 -->';
const comment = (id: number, body: string, created_at: string) => ({ id, body, created_at });

describe('upsertSingleComment 幂等性', () => {
  it('没有历史评论时创建一条', async () => {
    const calls = stubApi(({ method, path, body }) => {
      if (method === 'GET' && path.endsWith('/comments')) return { status: 200, payload: [] };
      if (method === 'POST' && path.endsWith('/comments')) {
        const payload = body as { body?: string };
        return { status: 201, payload: comment(1, payload.body ?? '', '2026-12-01T00:00:00Z') };
      }
      return { status: 404, payload: {} };
    });
    const result = await makeClient().upsertSingleComment(142, marker, `${marker}\n内容`);
    expect(result).toEqual({ action: 'created', commentId: 1, removedDuplicates: 0 });
    expect(calls.filter((item) => item.method === 'POST')).toHaveLength(1);
  });

  it('内容未变化时跳过写入', async () => {
    const existing = `${marker}\n内容`;
    const calls = stubApi(({ method, path }) =>
      method === 'GET' && path.endsWith('/comments')
        ? { status: 200, payload: [comment(7, existing, '2026-12-01T00:00:00Z')] }
        : { status: 404, payload: {} },
    );
    const result = await makeClient().upsertSingleComment(142, marker, existing);
    expect(result.action).toBe('skipped');
    expect(result.commentId).toBe(7);
    expect(calls.filter((item) => item.method !== 'GET')).toHaveLength(0);
  });

  it('内容变化时原地 PATCH', async () => {
    const calls = stubApi(({ method, path, body }) => {
      if (method === 'GET' && path.endsWith('/comments')) {
        return { status: 200, payload: [comment(7, `${marker}\n旧内容`, '2026-12-01T00:00:00Z')] };
      }
      if (method === 'PATCH' && path.includes('/issues/comments/7')) {
        return { status: 200, payload: comment(7, (body as { body: string }).body, '2026-12-01T00:00:00Z') };
      }
      return { status: 404, payload: {} };
    });
    const result = await makeClient().upsertSingleComment(142, marker, `${marker}\n新内容`);
    expect(result.action).toBe('updated');
    expect(calls.filter((item) => item.method === 'PATCH')).toHaveLength(1);
    expect(calls.filter((item) => item.method === 'POST')).toHaveLength(0);
  });

  it('历史重复评论被删除，只保留最早一条', async () => {
    const calls = stubApi(({ method, path, body }) => {
      if (method === 'GET' && path.endsWith('/comments')) {
        return {
          status: 200,
          payload: [
            comment(7, `${marker}\n旧 A`, '2026-11-01T00:00:00Z'),
            comment(8, `${marker}\n旧 B`, '2026-11-02T00:00:00Z'),
          ],
        };
      }
      if (method === 'DELETE' && path.includes('/issues/comments/8')) return { status: 204 };
      if (method === 'PATCH' && path.includes('/issues/comments/7')) {
        return { status: 200, payload: comment(7, (body as { body: string }).body, '2026-11-01T00:00:00Z') };
      }
      return { status: 404, payload: {} };
    });
    const result = await makeClient().upsertSingleComment(142, marker, `${marker}\n新内容`);
    expect(result.action).toBe('updated');
    expect(result.removedDuplicates).toBe(1);
    expect(calls.filter((item) => item.method === 'DELETE')).toHaveLength(1);
    expect(calls.filter((item) => item.method === 'POST')).toHaveLength(0);
  });
});

describe('GitHub REST 客户端', () => {
  it('addLabels 发送标签数组', async () => {
    const calls = stubApi(() => ({ status: 200, payload: [] }));
    await makeClient().addLabels(142, ['type: bug', 'priority: P1']);
    const post = calls.find((item) => item.method === 'POST');
    expect(post?.path).toBe('/repos/acme/report-kit/issues/142/labels');
    expect(post?.body).toEqual({ labels: ['type: bug', 'priority: P1'] });
  });

  it('空标签数组不发请求', async () => {
    const calls = stubApi(() => ({ status: 200, payload: [] }));
    await makeClient().addLabels(142, []);
    expect(calls).toHaveLength(0);
  });

  it('listRecentIssues 带 since 参数并解析列表', async () => {
    const calls = stubApi(({ path }) =>
      path === '/repos/acme/report-kit/issues'
        ? {
            status: 200,
            payload: [
              {
                number: 118,
                title: 'Crash on export',
                html_url: 'https://github.com/acme/report-kit/issues/118',
                created_at: '2026-11-28T14:03:11Z',
              },
            ],
          }
        : { status: 404, payload: {} },
    );
    const issues = await makeClient().listRecentIssues(new Date('2026-11-09T00:00:00Z'));
    expect(issues).toHaveLength(1);
    expect(calls[0]?.path).toBe('/repos/acme/report-kit/issues');
  });

  it('getIssue 解析 API 返回的 Issue', async () => {
    stubApi(() => ({
      status: 200,
      payload: {
        number: 142,
        title: 'Crash on export',
        body: null,
        html_url: 'https://github.com/acme/report-kit/issues/142',
        created_at: '2026-12-08T09:12:33Z',
      },
    }));
    const issue = await makeClient().getIssue(142);
    expect(issue.number).toBe(142);
    expect(issue.body).toBe('');
  });

  it('HTTP 错误抛出带上下文的 GitHubApiError', async () => {
    stubApi(() => ({ status: 403, payload: { message: 'rate limited' } }));
    await expect(makeClient().getIssue(142)).rejects.toThrow(GitHubApiError);
    await expect(makeClient().getIssue(142)).rejects.toThrow(/HTTP 403/);
  });
});
