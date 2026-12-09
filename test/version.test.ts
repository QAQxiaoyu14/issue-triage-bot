import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/config';
import { VERSION } from '../src/version';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as Record<string, unknown>;

describe('版本与工程元数据一致性', () => {
  it('源码版本常量与 package.json 一致，且为 v0.1.0', () => {
    expect(VERSION).toBe(pkg.version);
    expect(pkg.version).toBe('0.1.0');
  });

  it('默认评论 marker 带版本号', () => {
    expect(DEFAULT_CONFIG.comment.marker).toContain(`v${VERSION}`);
  });

  it('MIT 协议与 Node >=20 声明', () => {
    expect(pkg.license).toBe('MIT');
    expect((pkg.engines as Record<string, string>).node).toBe('>=20');
  });

  it('bin 指向编译产物', () => {
    expect((pkg.bin as Record<string, string>)['issue-triage-bot']).toBe('./dist/cli.js');
  });
});
