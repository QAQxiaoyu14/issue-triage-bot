import { describe, expect, it } from 'vitest';
import { BUILTIN_KEYWORDS, classifyByRules, containsKeyword } from '../src/classify';
import { DEFAULT_CONFIG, mergeConfig } from '../src/config';
import { ISSUE_TYPES } from '../src/types';

const classify = (title: string, body = '') =>
  classifyByRules(title, body, DEFAULT_CONFIG);

describe('关键词匹配', () => {
  it('拉丁短语使用词边界，debug 不会误命中 bug', () => {
    expect(containsKeyword('bug happens', 'bug')).toBe(true);
    expect(containsKeyword('debugging session', 'bug')).toBe(false);
    expect(containsKeyword('程序报错了', '报错')).toBe(true);
    expect(containsKeyword('stack trace attached', 'stack trace')).toBe(true);
  });

  it('五类内置关键词均非空', () => {
    for (const type of ISSUE_TYPES) {
      expect(BUILTIN_KEYWORDS[type].length).toBeGreaterThan(5);
    }
  });
});

describe('规则分类', () => {
  it('识别 bug', () => {
    const result = classify('App crashes when exporting a report with more than 1000 rows');
    expect(result.type).toBe('bug');
    expect(result.source).toBe('rules');
    expect(result.reason).toContain('命中关键词');
  });

  it('识别 feature', () => {
    expect(classify('Please add support for exporting to Parquet').type).toBe('feature');
  });

  it('识别 docs', () => {
    expect(classify('Typo in the README installation section').type).toBe('docs');
  });

  it('识别 question', () => {
    expect(classify('How do I configure a custom formatter?').type).toBe('question');
  });

  it('识别 chore', () => {
    expect(classify('Bump dev dependencies and fix CI lint').type).toBe('chore');
  });

  it('识别中文 issue', () => {
    expect(classify('导出报表时崩溃，报错信息如下').type).toBe('bug');
    expect(classify('希望支持导出 Parquet 格式').type).toBe('feature');
  });

  it('标题前缀 [Bug]: 是强信号', () => {
    const result = classify('[Bug]: cannot save settings');
    expect(result.type).toBe('bug');
    expect(result.reason).toContain('标题前缀');
  });

  it('标题命中权重高于正文', () => {
    const onlyTitle = classify('Crash on startup');
    const onlyBody = classify('Fresh install', 'The app crashes with a stack trace on startup');
    expect(onlyTitle.confidence).toBeGreaterThanOrEqual(onlyBody.confidence);
  });

  it('未命中任何关键词时回退到 defaultType 并给出低置信度', () => {
    const result = classify('Hello there');
    expect(result.type).toBe('question');
    expect(result.confidence).toBe(0.35);
    expect(result.reason).toContain('回退');
  });

  it('自定义关键词与内置关键词合并生效', () => {
    const config = mergeConfig({ classification: { keywords: { chore: ['同步文档站点'] } } });
    const result = classifyByRules('同步文档站点', '', config);
    expect(result.type).toBe('chore');
  });

  it('置信度上限 0.95 且不低于 0.35', () => {
    const result = classify('Bug: crash error exception failure broken regression');
    expect(result.confidence).toBeGreaterThan(0.35);
    expect(result.confidence).toBeLessThanOrEqual(0.95);
  });
});
