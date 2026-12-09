import { describe, expect, it } from 'vitest';
import {
  compactText,
  diceCoefficient,
  jaccard,
  lcsRatio,
  normalizeText,
  titleSimilarity,
  tokenize,
  truncate,
  wordCount,
} from '../src/text';

describe('文本归一化', () => {
  it('小写、去标点、去 URL、保留中文', () => {
    const result = normalizeText('Hello, WORLD! 版本 v2.4.1 https://example.com/a');
    expect(result).toContain('hello world');
    expect(result).toContain('版本');
    expect(result).not.toContain('https');
  });

  it('1000+ 与 more than 1000 归一后同形', () => {
    expect(normalizeText('exporting a report with 1000+ rows')).toContain('1000 rows');
    expect(normalizeText('exporting a report with more than 1000 rows')).toContain('1000 rows');
  });

  it('compactText 去掉空格', () => {
    expect(compactText('App crashes on export')).not.toContain(' ');
  });

  it('tokenize 去掉停用词并保留中文单字', () => {
    expect(tokenize('App crashes when exporting a report with 1000 rows')).toEqual([
      'crashes', 'exporting', 'report', '1000', 'rows',
    ]);
    expect(tokenize('程序崩溃')).toEqual(['程', '序', '崩', '溃']);
  });

  it('wordCount 同时统计英文词与中文字', () => {
    expect(wordCount('one two three')).toBe(3);
    expect(wordCount('中文测试')).toBe(2);
  });

  it('truncate 超长时截断', () => {
    expect(truncate('abcdef', 4)).toBe('abc…');
    expect(truncate('abc', 4)).toBe('abc');
  });
});

describe('相似度', () => {
  it('jaccard / dice / lcs 基础值正确', () => {
    expect(jaccard(['a', 'b'], ['b', 'c'])).toBeCloseTo(1 / 3);
    expect(diceCoefficient('abc', 'abd')).toBe(0.5);
    expect(lcsRatio('abc', 'abc')).toBe(1);
    expect(lcsRatio('', 'abc')).toBe(0);
  });

  it('相同标题相似度为 1', () => {
    expect(titleSimilarity('App crashes on export', 'App crashes on export')).toBe(1);
  });

  it('措辞略不同的标题超过默认阈值 0.65', () => {
    const score = titleSimilarity(
      'App crashes when exporting a report with more than 1000 rows',
      'App crashes when exporting a report with 1000+ rows',
    );
    expect(score).toBeGreaterThan(0.65);
  });

  it('无关标题低于阈值', () => {
    expect(titleSimilarity('App crashes on export', 'Add dark mode toggle')).toBeLessThan(0.3);
  });

  it('中文标题也能比较', () => {
    const score = titleSimilarity('导出报表超过 1000 行时崩溃', '导出报表 1000 行就崩溃了');
    expect(score).toBeGreaterThan(0.5);
  });
});
