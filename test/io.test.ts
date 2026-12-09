import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { InputError, loadLocalInput, parseIssue, parseRecentIssues } from '../src/io';

const validIssue = {
  number: 142,
  title: 'App crashes on export',
  body: 'It just crashes.',
  html_url: 'https://github.com/acme/report-kit/issues/142',
  created_at: '2026-12-08T09:12:33Z',
  state: 'open',
  user: { login: 'mira-chen' },
  labels: ['bug', { name: 'triage' }],
};

describe('parseIssue', () => {
  it('解析合法 Issue', () => {
    const issue = parseIssue(validIssue);
    expect(issue.number).toBe(142);
    expect(issue.title).toBe('App crashes on export');
    expect(issue.labels).toEqual(['bug', { name: 'triage' }]);
    expect(issue.user).toEqual({ login: 'mira-chen' });
    expect(issue.state).toBe('open');
  });

  it('body 为 null 时转为空字符串', () => {
    expect(parseIssue({ ...validIssue, body: null }).body).toBe('');
  });

  it('缺少必填字段时报错', () => {
    expect(() => parseIssue({ ...validIssue, number: 0 })).toThrow(InputError);
    expect(() => parseIssue({ ...validIssue, title: '' })).toThrow(/title/);
    expect(() => parseIssue({ ...validIssue, html_url: undefined })).toThrow(/html_url/);
    expect(() => parseIssue({ ...validIssue, created_at: 'yesterday' })).toThrow(/ISO 时间/);
    expect(() => parseIssue(null)).toThrow(InputError);
  });

  it('保留 pull_request 标记', () => {
    expect(parseIssue({ ...validIssue, pull_request: {} }).pull_request).toEqual({});
  });
});

describe('parseRecentIssues', () => {
  const candidate = {
    number: 118,
    title: 'Crash on export',
    html_url: 'https://github.com/acme/report-kit/issues/118',
    created_at: '2026-11-28T14:03:11Z',
  };

  it('接受数组和 { issues: [] } 两种形式', () => {
    expect(parseRecentIssues([candidate])).toHaveLength(1);
    expect(parseRecentIssues({ issues: [candidate] })).toHaveLength(1);
  });

  it('拒绝非法结构', () => {
    expect(() => parseRecentIssues({ nope: true })).toThrow(InputError);
    expect(() => parseRecentIssues([{ ...candidate, number: -1 }])).toThrow(/number/);
  });
});

describe('loadLocalInput', () => {
  it('读取真实样例 issue 与 recent 文件', async () => {
    const loaded = await loadLocalInput('examples/issue-bug.json', 'examples/recent-issues.json');
    expect(loaded.issue.number).toBe(142);
    expect(loaded.recent).toHaveLength(3);
  });

  it('支持单文件 bundle（issue + recentIssues）', async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'issue-triage-io-'));
    try {
      const bundle = path.join(tmp, 'bundle.json');
      writeFileSync(
        bundle,
        JSON.stringify({
          issue: validIssue,
          recentIssues: [
            {
              number: 118,
              title: 'Crash on export',
              html_url: 'https://github.com/acme/report-kit/issues/118',
              created_at: '2026-11-28T14:03:11Z',
            },
          ],
        }),
        'utf8',
      );
      const loaded = await loadLocalInput(bundle);
      expect(loaded.issue.number).toBe(142);
      expect(loaded.recent).toHaveLength(1);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('--recent 覆盖 bundle 里的 recentIssues', async () => {
    const loaded = await loadLocalInput('examples/issue-bug.json', 'examples/recent-issues.json');
    expect(loaded.recent.map((item) => item.number)).toEqual([118, 95, 61]);
  });

  it('文件不存在或 JSON 非法时给出明确错误', async () => {
    await expect(loadLocalInput('examples/does-not-exist.json')).rejects.toThrow(/无法读取/);
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'issue-triage-io-'));
    try {
      const bad = path.join(tmp, 'bad.json');
      writeFileSync(bad, '{not json', 'utf8');
      await expect(loadLocalInput(bad)).rejects.toThrow(/不是合法 JSON/);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
