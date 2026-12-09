import { describe, expect, it } from 'vitest';
import { buildLabels } from '../src/labels';
import { renderFollowUpComment } from '../src/comment';
import { DEFAULT_CONFIG, mergeConfig } from '../src/config';
import { triageIssue } from '../src/analyzer';
import { createRulesProvider } from '../src/providers/rules';
import type { DuplicateMatch, Issue, PriorityResult, QualityResult } from '../src/types';

const qualityAll: QualityResult = {
  tooVague: true,
  missingReproduction: true,
  missingEnvironment: true,
  missingLogs: true,
  needsFollowUp: true,
  notes: ['正文过短'],
};

describe('renderFollowUpComment', () => {
  it('只列出确实缺失的项目', () => {
    const text = renderFollowUpComment({
      ...qualityAll,
      missingLogs: false,
      tooVague: false,
    });
    expect(text).toContain('复现步骤');
    expect(text).toContain('运行环境');
    expect(text).not.toContain('日志或错误堆栈');
    expect(text).not.toContain('更详细的描述');
    expect(text).toContain('感谢提交');
  });

  it('无缺失时返回空字符串', () => {
    expect(renderFollowUpComment({
      ...qualityAll,
      tooVague: false,
      missingReproduction: false,
      missingEnvironment: false,
      missingLogs: false,
      needsFollowUp: false,
    })).toBe('');
  });
});

describe('buildLabels', () => {
  const classification = {
    type: 'bug' as const,
    confidence: 0.8,
    reason: 'x',
    source: 'rules' as const,
  };
  const priority: PriorityResult = {
    level: 'P1', reason: 'x', matchedRules: [], hardSignal: true,
  };

  it('按类型/优先级/缺失项/重复项生成并去重', () => {
    const duplicate: DuplicateMatch = {
      number: 118,
      title: 'Crash on export',
      html_url: 'https://github.com/acme/report-kit/issues/118',
      created_at: '2026-11-28T14:03:11Z',
      score: 0.82,
    };
    const labels = buildLabels(classification, priority, qualityAll, [duplicate], DEFAULT_CONFIG);
    expect(labels).toEqual([
      'type: bug', 'priority: P1', 'needs: reproduction',
      'needs: logs', 'needs: environment', 'possible duplicate',
    ]);
  });

  it('自定义映射生效', () => {
    const config = mergeConfig({
      labels: { type: { bug: 'kind/bug' }, extra: { needsLogs: 'needs/logs!' } },
    });
    const labels = buildLabels(classification, priority, qualityAll, [], config);
    expect(labels).toContain('kind/bug');
    expect(labels).toContain('needs/logs!');
    expect(labels).not.toContain('possible duplicate');
  });
});

describe('renderSummaryComment', () => {
  const issue: Issue = {
    number: 142,
    title: 'App crashes when exporting a report with more than 1000 rows',
    body: 'It just crashes. Please fix.',
    html_url: 'https://github.com/acme/report-kit/issues/142',
    created_at: '2026-12-08T09:12:33Z',
  };

  it('以 marker 开头，包含表格、理由、追问、重复链接与脚注', async () => {
    const result = await triageIssue(issue, [], DEFAULT_CONFIG, createRulesProvider(DEFAULT_CONFIG));
    expect(result.summaryComment.startsWith(DEFAULT_CONFIG.comment.marker)).toBe(true);
    expect(result.summaryComment).toContain('| 项目 | 判定 |');
    expect(result.summaryComment).toContain('**分类理由**');
    expect(result.summaryComment).toContain('**优先级理由**');
    expect(result.summaryComment).toContain('### 📝 需要补充信息');
    expect(result.summaryComment).toContain('issue-triage-bot v0.1.0');
    expect(result.summaryComment).toContain('不会重复刷屏');
  });

  it('无重复时给出明确的阴性结论，而不是编造链接', async () => {
    const result = await triageIssue(issue, [], DEFAULT_CONFIG, createRulesProvider(DEFAULT_CONFIG));
    expect(result.summaryComment).toContain('未发现相似度达到');
    expect(result.duplicates).toHaveLength(0);
  });

  it('warnings 会以引用块呈现在评论中', async () => {
    const config = mergeConfig({ provider: 'openai' });
    const provider = {
      name: 'openai' as const,
      analyze: async () => ({ ok: false as const, warning: '模型不可用，已回退到纯规则模式' }),
    };
    const result = await triageIssue(issue, [], config, provider);
    expect(result.summaryComment).toContain('> ⚠️ 模型不可用，已回退到纯规则模式');
  });
});
