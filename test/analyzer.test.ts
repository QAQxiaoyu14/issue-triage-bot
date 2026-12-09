import { describe, expect, it } from 'vitest';
import { triageIssue } from '../src/analyzer';
import { DEFAULT_CONFIG, mergeConfig } from '../src/config';
import { createRulesProvider } from '../src/providers/rules';
import type {
  AnalysisDraft,
  AnalysisProvider,
  Config,
  Issue,
  ProviderName,
  ProviderOutcome,
  RecentIssue,
} from '../src/types';

const NOW = new Date('2026-12-09T00:00:00Z');

const bugIssue: Issue = {
  number: 142,
  title: 'App crashes when exporting a report with more than 1000 rows',
  body: 'It just crashes. Please fix.',
  html_url: 'https://github.com/acme/report-kit/issues/142',
  created_at: '2026-12-08T09:12:33Z',
};

const featureIssue: Issue = {
  number: 137,
  title: 'Add support for exporting reports to Parquet format',
  body: 'We archive every generated report in a data lake and a native Parquet export would remove a conversion step. ' +
    'The analytics team runs weekly aggregations and re-parsing CSV adds about 20 minutes to every run.',
  html_url: 'https://github.com/acme/report-kit/issues/137',
  created_at: '2026-12-05T11:24:00Z',
};

const recent: RecentIssue[] = [
  {
    number: 118,
    title: 'App crashes when exporting a report with 1000+ rows',
    html_url: 'https://github.com/acme/report-kit/issues/118',
    created_at: '2026-11-28T14:03:11Z',
  },
];

function makeDraft(overrides: Partial<AnalysisDraft> = {}): AnalysisDraft {
  return {
    type: 'bug',
    priority: 'P2',
    confidence: 0.9,
    typeReason: '模型判断：这是一个功能缺陷',
    priorityReason: '模型判断：影响范围有限',
    ...overrides,
  };
}

function fakeProvider(outcome: ProviderOutcome, name: ProviderName = 'openai'): AnalysisProvider {
  return { name, analyze: async () => outcome };
}

const run = (
  issue: Issue,
  config: Config,
  provider: AnalysisProvider,
  candidates: RecentIssue[] = recent,
) => triageIssue(issue, candidates, config, provider, NOW);

describe('triageIssue 规则模式端到端', () => {
  it('bug 样例产出完整结果与唯一汇总评论', async () => {
    const result = await run(bugIssue, DEFAULT_CONFIG, createRulesProvider(DEFAULT_CONFIG));
    expect(result.provider).toBe('rules');
    expect(result.classification.type).toBe('bug');
    expect(result.classification.source).toBe('rules');
    expect(result.priority.level).toBe('P1');
    expect(result.priority.hardSignal).toBe(true);
    expect(result.labels).toEqual([
      'type: bug', 'priority: P1', 'needs: reproduction',
      'needs: logs', 'needs: environment', 'possible duplicate',
    ]);
    expect(result.quality.needsFollowUp).toBe(true);
    expect(result.followUpComment).toContain('复现步骤');
    expect(result.duplicates[0]?.number).toBe(118);
    expect(result.summaryComment.startsWith(DEFAULT_CONFIG.comment.marker)).toBe(true);
    expect(result.summaryComment).toContain('https://github.com/acme/report-kit/issues/118');
    expect(result.summaryComment).toContain('需要补充信息');
    expect(result.warnings).toEqual([]);
  });

  it('feature 样例不追问，优先级为基线 P3', async () => {
    const result = await run(featureIssue, DEFAULT_CONFIG, createRulesProvider(DEFAULT_CONFIG));
    expect(result.classification.type).toBe('feature');
    expect(result.priority.level).toBe('P3');
    expect(result.quality.needsFollowUp).toBe(false);
    expect(result.followUpComment).toBeNull();
    expect(result.labels).toEqual(['type: feature', 'priority: P3']);
    expect(result.duplicates).toEqual([]);
  });

  it('自定义标签映射与优先级规则生效', async () => {
    const config = mergeConfig({
      labels: { type: { bug: 'kind/bug' }, priority: { P0: 'prio/P0' } },
      priority: {
        rules: [{ level: 'P0', keywords: ['导出数据损坏'], reason: '会造成数据丢失' }],
      },
    });
    const result = await run(
      { ...bugIssue, title: '导出数据损坏 when exporting' },
      config,
      createRulesProvider(config),
    );
    expect(result.priority.level).toBe('P0');
    expect(result.labels).toContain('kind/bug');
    expect(result.labels).toContain('prio/P0');
    expect(result.priority.reason).toContain('会造成数据丢失');
  });

  it('关闭追问后不生成追问文本', async () => {
    const config = mergeConfig({ quality: { followUpEnabled: false } });
    const result = await run(bugIssue, config, createRulesProvider(config));
    expect(result.quality.needsFollowUp).toBe(true);
    expect(result.followUpComment).toBeNull();
    expect(result.summaryComment).not.toContain('### 📝 需要补充信息');
  });

  it('关闭查重后不打重复标签', async () => {
    const config = mergeConfig({ dedup: { enabled: false } });
    const result = await run(bugIssue, config, createRulesProvider(config));
    expect(result.duplicates).toEqual([]);
    expect(result.labels).not.toContain('possible duplicate');
  });

  it('无关键词时使用可配置的默认类型', async () => {
    const config = mergeConfig({ classification: { defaultType: 'chore' } });
    const result = await run(
      { ...bugIssue, title: 'Hello there', body: '' },
      config,
      createRulesProvider(config),
    );
    expect(result.classification.type).toBe('chore');
  });
});

describe('triageIssue 模型模式与回退', () => {
  it('无硬信号时采用模型建议的优先级', async () => {
    const result = await run(
      featureIssue,
      mergeConfig({ provider: 'openai' }),
      fakeProvider({ ok: true, draft: makeDraft({ type: 'feature', priority: 'P2' }) }),
    );
    expect(result.classification.source).toBe('llm');
    expect(result.priority.level).toBe('P2');
    expect(result.priority.reason).toContain('模型判定');
    expect(result.summaryComment).toContain('模型模式');
  });

  it('模型与规则判断一致时把模型理由并入', async () => {
    const result = await run(
      featureIssue,
      mergeConfig({ provider: 'openai' }),
      fakeProvider({ ok: true, draft: makeDraft({ type: 'feature', priority: 'P3' }) }),
    );
    expect(result.priority.reason).toContain('模型判断一致');
  });

  it('命中硬信号时保留规则优先级并给出 warning', async () => {
    const result = await run(
      bugIssue,
      mergeConfig({ provider: 'openai' }),
      fakeProvider({ ok: true, draft: makeDraft({ priority: 'P3' }) }),
    );
    expect(result.priority.level).toBe('P1');
    expect(result.warnings.join(' ')).toContain('硬信号');
    expect(result.summaryComment).toContain('⚠️');
  });

  it('分类分歧时写清两种依据', async () => {
    const result = await run(
      bugIssue,
      mergeConfig({ provider: 'openai' }),
      fakeProvider({ ok: true, draft: makeDraft({ type: 'question' }) }),
    );
    expect(result.classification.type).toBe('question');
    expect(result.warnings.join(' ')).toContain('规则判定');
    expect(result.warnings.join(' ')).toContain('规则依据');
  });

  it('模型不可用时回退规则模式且结果仍完整', async () => {
    const result = await run(
      bugIssue,
      mergeConfig({ provider: 'deepseek' }),
      fakeProvider({ ok: false, warning: 'DEEPSEEK 超时，已回退到纯规则模式' }, 'deepseek'),
    );
    expect(result.classification.source).toBe('rules');
    expect(result.classification.type).toBe('bug');
    expect(result.priority.level).toBe('P1');
    expect(result.warnings).toHaveLength(1);
    expect(result.summaryComment).toContain('已回退到纯规则模式');
  });

  it('模型置信度越界被夹到 [0,1]', async () => {
    const result = await run(
      featureIssue,
      mergeConfig({ provider: 'openai' }),
      fakeProvider({ ok: true, draft: makeDraft({ type: 'feature', confidence: 7 }) }),
    );
    expect(result.classification.confidence).toBe(1);
  });
});
