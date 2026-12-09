import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'dist/cli.js');
const example = (name) => path.join(root, 'examples', name);

// Keep the smoke run deterministic: no model credentials, no network calls.
const env = { ...process.env, NO_COLOR: '1' };
for (const key of ['OPENAI_API_KEY', 'DEEPSEEK_API_KEY', 'XAI_API_KEY']) delete env[key];

function run(args, { expectFailure = false } = {}) {
  try {
    const stdout = execFileSync(process.execPath, [cli, ...args], {
      cwd: root,
      encoding: 'utf8',
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (expectFailure) throw new Error(`命令本应失败却成功了：${args.join(' ')}`);
    return stdout;
  } catch (error) {
    if (expectFailure) return String(error.stdout ?? '');
    const detail = error.stderr ? String(error.stderr) : String(error.message);
    throw new Error(`命令失败：${args.join(' ')}\n${detail}`);
  }
}

let passed = 0;

function check(name, fn) {
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

assert.ok(existsSync(cli), '缺少 dist/cli.js，请先执行 npm run build');
console.log('CLI 冒烟检查：');

check('--version 报告 v0.1.0', () => {
  assert.match(run(['--version']), /0\.1\.0/);
});

check('providers 列出全部五个后端', () => {
  const output = run(['providers']);
  for (const name of ['rules', 'openai', 'deepseek', 'grok', 'ollama']) {
    assert.ok(output.includes(name), `providers 缺少 ${name}`);
  }
  assert.ok(output.includes('OPENAI_API_KEY'));
  assert.ok(output.includes('(无需 Key)'));
});

check('validate-config 解析自定义配置', () => {
  const output = run(['validate-config', '--config', example('config.yml')]);
  assert.match(output, /配置有效/);
  assert.ok(output.includes('kind/bug'));
  assert.ok(output.includes('导出数据损坏'));
});

const jsonOutput = run([
  'analyze',
  '--input', example('issue-bug.json'),
  '--recent', example('recent-issues.json'),
  '--config', example('config.yml'),
  '--format', 'json',
]);
const bug = JSON.parse(jsonOutput);

check('Bug 样例：分类 / 优先级 / 置信度', () => {
  assert.equal(bug.classification.type, 'bug');
  assert.equal(bug.classification.source, 'rules');
  assert.ok(bug.classification.confidence > 0.5);
  assert.equal(bug.priority.level, 'P1');
  assert.ok(bug.priority.reason.includes('硬信号'));
});

check('Bug 样例：自定义标签映射全部生效', () => {
  for (const label of [
    'kind/bug', 'prio/P1', 'needs/repro', 'needs/logs', 'needs/env', 'maybe-duplicate',
  ]) {
    assert.ok(bug.labels.includes(label), `缺少标签 ${label}`);
  }
});

check('Bug 样例：四项信息缺失均被检出并生成追问', () => {
  assert.equal(bug.quality.tooVague, true);
  assert.equal(bug.quality.missingReproduction, true);
  assert.equal(bug.quality.missingEnvironment, true);
  assert.equal(bug.quality.missingLogs, true);
  assert.equal(bug.quality.needsFollowUp, true);
  assert.ok(bug.followUpComment.includes('复现步骤'));
  assert.ok(bug.followUpComment.includes('运行环境'));
  assert.ok(bug.followUpComment.includes('日志或错误堆栈'));
});

check('查重：命中 #118、排除低相似 #95 与过期 #61', () => {
  const numbers = bug.duplicates.map((item) => item.number);
  assert.ok(numbers.includes(118), `未命中 #118，实际 ${JSON.stringify(numbers)}`);
  assert.ok(!numbers.includes(95), '#95 相似度不足，不应命中');
  assert.ok(!numbers.includes(61), '#61 超过 30 天窗口，不应命中');
  assert.ok(bug.duplicates[0].score >= 0.65);
});

check('汇总评论：单条 marker、含重复链接与追问', () => {
  assert.ok(bug.summaryComment.startsWith('<!-- issue-triage-bot:v0.1.0 -->'));
  assert.ok(bug.summaryComment.includes('https://github.com/acme/report-kit/issues/118'));
  assert.ok(bug.summaryComment.includes('需要补充信息'));
  assert.ok(bug.summaryComment.includes('prio/P1'));
  assert.equal(bug.warnings.length, 0);
});

const markdown = run([
  'analyze',
  '--input', example('issue-bug.json'),
  '--recent', example('recent-issues.json'),
  '--config', example('config.yml'),
  '--format', 'markdown',
]);
check('markdown 输出可读且写入 examples/output.md', () => {
  assert.ok(markdown.includes('## 🧭 Issue Triage 结果'));
  writeFileSync(example('output.md'), markdown.endsWith('\n') ? markdown : `${markdown}\n`, 'utf8');
});

check('Feature 样例：不追问、P3、无重复', () => {
  const feature = JSON.parse(run([
    'analyze',
    '--input', example('issue-feature.json'),
    '--recent', example('recent-issues.json'),
    '--format', 'json',
  ]));
  assert.equal(feature.classification.type, 'feature');
  assert.equal(feature.priority.level, 'P3');
  assert.equal(feature.quality.needsFollowUp, false);
  assert.equal(feature.followUpComment, null);
  assert.equal(feature.duplicates.length, 0);
  assert.ok(feature.labels.includes('type: feature'));
});

check('默认规则模式（不带配置文件）可独立运行', () => {
  const result = JSON.parse(run([
    'analyze', '--input', example('issue-bug.json'),
    '--recent', example('recent-issues.json'),
    '--provider', 'rules', '--format', 'json',
  ]));
  assert.equal(result.classification.source, 'rules');
  assert.ok(result.labels.includes('type: bug'));
  assert.ok(result.labels.includes('priority: P1'));
});

check('LLM 缺少 API Key 时安全回退规则模式（不发网络请求）', () => {
  const result = JSON.parse(run([
    'analyze', '--input', example('issue-bug.json'),
    '--recent', example('recent-issues.json'),
    '--provider', 'openai', '--format', 'json',
  ]));
  assert.equal(result.classification.type, 'bug');
  assert.ok(result.warnings.some((item) => item.includes('OPENAI_API_KEY')));
  assert.ok(result.summaryComment.includes('已回退'));
});

check('--out 把真实结果写入文件', () => {
  const target = path.join(root, 'examples', '.smoke-out.json');
  rmSync(target, { force: true });
  run([
    'analyze', '--input', example('issue-feature.json'),
    '--format', 'json', '--out', target,
  ]);
  assert.equal(JSON.parse(readFileSync(target, 'utf8')).classification.type, 'feature');
  rmSync(target, { force: true });
});

check('非法输入给出明确错误并以非零状态退出', () => {
  try {
    execFileSync(process.execPath, [cli, 'analyze', '--input', example('missing.json')], {
      cwd: root, encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'],
    });
    throw new Error('应当失败');
  } catch (error) {
    assert.equal(error.status, 1);
    assert.match(String(error.stderr), /无法读取/);
  }
});

console.log(`CLI 冒烟：全部通过（${passed} 项）`);
