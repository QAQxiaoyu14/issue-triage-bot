import { describe, expect, it } from 'vitest';
import { assessQuality, hasEnvironment, hasLogs, hasReproduction } from '../src/quality';
import { DEFAULT_CONFIG, mergeConfig } from '../src/config';

describe('信息完整性检测', () => {
  it('识别显式复现步骤标题', () => {
    expect(hasReproduction('Steps to reproduce:\n1. open the app\n2. click export')).toBe(true);
    expect(hasReproduction('复现步骤：\n1. 打开\n2. 点击')).toBe(true);
  });

  it('识别编号列表形式的步骤', () => {
    expect(hasReproduction('1. 打开页面\n2. 点击导出\n3. 观察结果')).toBe(true);
  });

  it('普通描述不算复现步骤', () => {
    expect(hasReproduction('It just crashes. Please fix.')).toBe(false);
  });

  it('识别环境与版本信息', () => {
    expect(hasEnvironment('report-kit 2.4.1, Node 20.11.1, Ubuntu 22.04')).toBe(true);
    expect(hasEnvironment('运行环境：Windows 11，Chrome 120')).toBe(true);
    expect(hasEnvironment('It just crashes')).toBe(false);
  });

  it('识别代码块与错误签名', () => {
    expect(hasLogs('```\nError: boom\n  at export (report.js:42)\n```')).toBe(true);
    expect(hasLogs('Stack trace: TypeError at handler')).toBe(true);
    expect(hasLogs('报错信息如下')).toBe(true);
    expect(hasLogs('It just crashes')).toBe(false);
  });
});

describe('assessQuality', () => {
  const shortBug = 'It just crashes. Please fix.';
  const longFeature =
    'We archive every generated report in a data lake and a native Parquet export would remove a conversion step. ' +
    'The analytics team runs weekly aggregations over the exported files and re-parsing CSV adds about 20 minutes.';

  it('简短 bug 四项全缺，需要追问', () => {
    const result = assessQuality('App crashes on export', shortBug, 'bug', DEFAULT_CONFIG);
    expect(result.tooVague).toBe(true);
    expect(result.missingReproduction).toBe(true);
    expect(result.missingEnvironment).toBe(true);
    expect(result.missingLogs).toBe(true);
    expect(result.needsFollowUp).toBe(true);
    expect(result.notes).toHaveLength(4);
  });

  it('feature 默认不要求复现步骤/日志/环境', () => {
    const result = assessQuality('Add support for Parquet', longFeature, 'feature', DEFAULT_CONFIG);
    expect(result.tooVague).toBe(false);
    expect(result.missingReproduction).toBe(false);
    expect(result.missingLogs).toBe(false);
    expect(result.needsFollowUp).toBe(false);
  });

  it('requireReproFor 可配置为其他类型', () => {
    const config = mergeConfig({ quality: { requireReproFor: ['bug', 'feature'] } });
    const result = assessQuality('Add support for Parquet', longFeature, 'feature', config);
    expect(result.missingReproduction).toBe(true);
    expect(result.needsFollowUp).toBe(true);
  });

  it('包含完整信息的 bug 不需要追问', () => {
    const detailed = [
      'Steps to reproduce:',
      '1. Open the report page',
      '2. Export 1500 rows to CSV',
      '',
      'Environment: report-kit 2.4.1, Node 20.11.1, Ubuntu 22.04',
      '',
      '```',
      'Error: RangeError at exportRows (report.js:42)',
      '```',
      'Expected the export to finish, but the process exits with the stack trace above.',
    ].join('\n');
    const result = assessQuality('Export fails above 1000 rows', detailed, 'bug', DEFAULT_CONFIG);
    expect(result.needsFollowUp).toBe(false);
  });

  it('minBodyLength 可调', () => {
    const config = mergeConfig({ quality: { minBodyLength: 0 } });
    const result = assessQuality(
      'Export fails',
      'one two three four five six seven eight nine ten eleven twelve',
      'bug',
      config,
    );
    expect(result.tooVague).toBe(false);
  });
});
