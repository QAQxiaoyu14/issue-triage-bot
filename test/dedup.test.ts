import { describe, expect, it } from 'vitest';
import { findDuplicates } from '../src/dedup';
import { DEFAULT_CONFIG, mergeConfig } from '../src/config';
import type { Issue, RecentIssue } from '../src/types';

const NOW = new Date('2026-12-09T00:00:00Z');

const issue: Issue = {
  number: 142,
  title: 'App crashes when exporting a report with more than 1000 rows',
  body: 'It just crashes.',
  html_url: 'https://github.com/acme/report-kit/issues/142',
  created_at: '2026-12-08T09:12:33Z',
};

const recent: RecentIssue[] = [
  {
    number: 118,
    title: 'App crashes when exporting a report with 1000+ rows',
    html_url: 'https://github.com/acme/report-kit/issues/118',
    created_at: '2026-11-28T14:03:11Z',
  },
  {
    number: 95,
    title: 'Crash on large CSV export',
    html_url: 'https://github.com/acme/report-kit/issues/95',
    created_at: '2026-11-20T08:41:02Z',
  },
  {
    number: 61,
    title: 'App crashes when exporting a report with more than 1000 rows',
    html_url: 'https://github.com/acme/report-kit/issues/61',
    created_at: '2026-06-01T10:00:00Z',
  },
  {
    number: 143,
    title: 'App crashes when exporting a report with more than 1000 rows',
    html_url: 'https://github.com/acme/report-kit/pulls/143',
    created_at: '2026-12-07T10:00:00Z',
    pull_request: {},
  },
  {
    number: 142,
    title: 'App crashes when exporting a report with more than 1000 rows',
    html_url: 'https://github.com/acme/report-kit/issues/142',
    created_at: '2026-12-08T09:12:33Z',
  },
];

const find = (config = DEFAULT_CONFIG) => findDuplicates(issue, recent, config, NOW);

describe('查重', () => {
  it('命中窗口内的相似标题并返回链接与分数', () => {
    const matches = find();
    expect(matches).toHaveLength(1);
    expect(matches[0]!.number).toBe(118);
    expect(matches[0]!.html_url).toContain('/issues/118');
    expect(matches[0]!.score).toBeGreaterThanOrEqual(DEFAULT_CONFIG.dedup.threshold);
  });

  it('排除超过 30 天窗口的完全同标题 Issue', () => {
    expect(find().some((match) => match.number === 61)).toBe(false);
  });

  it('排除相似度不足的 Issue 与 Pull Request 与自身', () => {
    const numbers = find().map((match) => match.number);
    expect(numbers).not.toContain(95);
    expect(numbers).not.toContain(143);
    expect(numbers).not.toContain(142);
  });

  it('窗口可配置', () => {
    expect(find(mergeConfig({ dedup: { windowDays: 5 } }))).toHaveLength(0);
  });

  it('阈值可配置', () => {
    expect(find(mergeConfig({ dedup: { threshold: 0.99 } }))).toHaveLength(0);
  });

  it('enabled=false 时不做查重', () => {
    expect(find(mergeConfig({ dedup: { enabled: false } }))).toHaveLength(0);
  });

  it('maxResults 限制条数，按相似度降序', () => {
    const one = find(mergeConfig({ dedup: { threshold: 0, maxResults: 2 } }));
    expect(one).toHaveLength(2);
    expect(one[0]!.score).toBeGreaterThanOrEqual(one[1]!.score);
  });

  it('maxResults=0 直接返回空', () => {
    expect(find(mergeConfig({ dedup: { maxResults: 0 } }))).toHaveLength(0);
  });

  it('忽略无效日期的候选', () => {
    const malformed: RecentIssue[] = [
      { ...recent[0]!, created_at: 'not-a-date' },
    ];
    expect(findDuplicates(issue, malformed, DEFAULT_CONFIG, NOW)).toHaveLength(0);
  });
});
