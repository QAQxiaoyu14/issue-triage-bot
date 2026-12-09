import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applyOverrides,
  ConfigError,
  DEFAULT_CONFIG,
  loadConfig,
  mergeConfig,
  parseConfig,
  validateConfig,
} from '../src/config';
import { VERSION } from '../src/version';

const defaultYaml = readFileSync(path.join(process.cwd(), 'config.default.yml'), 'utf8');

describe('默认配置', () => {
  it('validateConfig(DEFAULT_CONFIG) 返回等价的独立对象', () => {
    const validated = validateConfig(DEFAULT_CONFIG);
    expect(validated).toEqual(DEFAULT_CONFIG);
    expect(validated).not.toBe(DEFAULT_CONFIG);
  });

  it('config.default.yml 与代码中的 DEFAULT_CONFIG 完全一致', () => {
    expect(parseConfig(defaultYaml)).toEqual(DEFAULT_CONFIG);
  });

  it('默认是无 API Key 的规则模式，查重窗口 30 天', () => {
    expect(DEFAULT_CONFIG.provider).toBe('rules');
    expect(DEFAULT_CONFIG.dedup.windowDays).toBe(30);
    expect(DEFAULT_CONFIG.quality.requireReproFor).toEqual(['bug']);
  });

  it('marker 带版本号', () => {
    expect(DEFAULT_CONFIG.comment.marker).toContain(VERSION);
  });
});

describe('深合并', () => {
  it('只覆盖传入的字段', () => {
    const config = mergeConfig({ provider: 'openai' });
    expect(config.provider).toBe('openai');
    expect(config.labels).toEqual(DEFAULT_CONFIG.labels);
    expect(config.dedup).toEqual(DEFAULT_CONFIG.dedup);
  });

  it('嵌套字段可以单独覆盖', () => {
    const config = parseConfig('labels:\n  type:\n    bug: "kind/bug"\n');
    expect(config.labels.type.bug).toBe('kind/bug');
    expect(config.labels.type.feature).toBe('type: feature');
    expect(config.labels.priority.P0).toBe('priority: P0');
  });

  it('数组字段整体替换', () => {
    const config = parseConfig('quality:\n  requireReproFor: [feature, docs]\n');
    expect(config.quality.requireReproFor).toEqual(['feature', 'docs']);
  });

  it('拒绝未知配置项', () => {
    expect(() => parseConfig('dedup:\n  windowsDays: 7\n')).toThrow(ConfigError);
    expect(() => parseConfig('dedup:\n  windowsDays: 7\n')).toThrow(/未知配置项/);
  });

  it('不修改 DEFAULT_CONFIG 本身', () => {
    mergeConfig({ labels: { type: { bug: 'changed' } } });
    expect(DEFAULT_CONFIG.labels.type.bug).toBe('type: bug');
  });
});

describe('配置校验', () => {
  it('拒绝非法 provider', () => {
    expect(() => parseConfig('provider: claude\n')).toThrow(/provider/);
  });

  it('拒绝越界阈值', () => {
    expect(() => parseConfig('dedup:\n  threshold: 1.5\n')).toThrow(/threshold/);
    expect(() => parseConfig('dedup:\n  threshold: "high"\n')).toThrow(/threshold/);
  });

  it('拒绝非法优先级规则', () => {
    expect(() => parseConfig('priority:\n  rules:\n    - level: P9\n      keywords: [x]\n      reason: bad\n')).toThrow(/level/);
    expect(() => parseConfig('priority:\n  rules:\n    - level: P0\n      keywords: []\n      reason: bad\n')).toThrow(/至少要有一个关键词/);
  });

  it('拒绝不是 HTML 注释的 marker', () => {
    expect(() => parseConfig('comment:\n  marker: "bot-comment"\n')).toThrow(/HTML 注释/);
  });

  it('拒绝非法 YAML 与空配置', () => {
    expect(() => parseConfig('provider: [unclosed')).toThrow(/YAML 解析失败/);
    expect(() => parseConfig('')).toThrow(/配置文件为空/);
  });

  it('拒绝非法 requireReproFor 类型', () => {
    expect(() => parseConfig('quality:\n  requireReproFor: [unknown-type]\n')).toThrow(/requireReproFor/);
  });
});

describe('覆盖与加载', () => {
  it('applyOverrides 覆盖 provider / 查重参数', () => {
    const config = applyOverrides(DEFAULT_CONFIG, {
      provider: 'ollama',
      model: 'qwen2.5',
      windowDays: 14,
      threshold: 0.8,
    });
    expect(config.provider).toBe('ollama');
    expect(config.llm.model).toBe('qwen2.5');
    expect(config.dedup.windowDays).toBe(14);
    expect(config.dedup.threshold).toBe(0.8);
  });

  it('applyOverrides 拒绝非法值', () => {
    expect(() => applyOverrides(DEFAULT_CONFIG, { threshold: 2 })).toThrow(/threshold/);
  });

  it('loadConfig 读取真实示例配置并应用自定义标签', async () => {
    const config = await loadConfig(path.join(process.cwd(), 'examples/config.yml'));
    expect(config.labels.type.bug).toBe('kind/bug');
    expect(config.priority.rules).toHaveLength(2);
    expect(config.classification.keywords.bug).toContain('导出失败');
  });

  it('loadConfig 无路径时返回默认配置', async () => {
    expect(await loadConfig()).toEqual(DEFAULT_CONFIG);
  });
});
