import { describe, expect, it } from 'vitest';
import { isMoreSevere, isValidPriorityLevel, prioritizeByRules } from '../src/priority';
import { DEFAULT_CONFIG, mergeConfig } from '../src/config';

const evaluate = (title: string, body = '', type = 'bug', config = DEFAULT_CONFIG) =>
  prioritizeByRules(title, body, type as 'bug', config);

describe('优先级规则', () => {
  it('数据丢失命中 P0 硬信号', () => {
    const result = evaluate('Customer data loss after upgrading to 2.4');
    expect(result.level).toBe('P0');
    expect(result.hardSignal).toBe(true);
    expect(result.reason).toContain('数据安全');
  });

  it('安全漏洞命中 P0 硬信号', () => {
    expect(evaluate('Found a security vulnerability in the token endpoint').level).toBe('P0');
  });

  it('崩溃命中 P1 硬信号', () => {
    const result = evaluate('App crashes on startup');
    expect(result.level).toBe('P1');
    expect(result.hardSignal).toBe(true);
    expect(result.matchedRules.join(' ')).toContain('核心功能崩溃');
  });

  it('中文关键词同样生效', () => {
    expect(evaluate('导出时崩溃并闪退').level).toBe('P1');
  });

  it('未命中规则时使用类型基线', () => {
    const result = evaluate('Something odd happened on Tuesday');
    expect(result.level).toBe('P2');
    expect(result.hardSignal).toBe(false);
    expect(result.matchedRules).toHaveLength(0);
    expect(result.reason).toContain('基线');
  });

  it('feature 基线为 P3', () => {
    expect(evaluate('Add support for Parquet export', '', 'feature').level).toBe('P3');
  });

  it('多个命中取最严重级别', () => {
    const result = evaluate('Crash with error and data loss');
    expect(result.level).toBe('P0');
    expect(result.matchedRules.length).toBeGreaterThan(1);
  });

  it('自定义规则优先于内置基线并视为硬信号', () => {
    const config = mergeConfig({
      priority: {
        rules: [
          { level: 'P0', keywords: ['阻塞发版'], reason: '阻塞版本发布，需要立即处理' },
        ],
      },
    });
    const result = evaluate('这个缺陷阻塞发版', '', 'bug', config);
    expect(result.level).toBe('P0');
    expect(result.hardSignal).toBe(true);
    expect(result.reason).toContain('阻塞版本发布');
  });

  it('自定义标签与基线可同时配置', () => {
    const config = mergeConfig({ priority: { base: { bug: 'P3' } } });
    expect(evaluate('Something odd happened', '', 'bug', config).level).toBe('P3');
  });
});

describe('优先级辅助函数', () => {
  it('isMoreSevere 排序正确', () => {
    expect(isMoreSevere('P0', 'P1')).toBe(true);
    expect(isMoreSevere('P3', 'P1')).toBe(false);
    expect(isMoreSevere('P2', 'P2')).toBe(false);
  });

  it('isValidPriorityLevel 校验枚举', () => {
    expect(isValidPriorityLevel('P1')).toBe(true);
    expect(isValidPriorityLevel('P9')).toBe(false);
    expect(isValidPriorityLevel(1)).toBe(false);
  });
});
