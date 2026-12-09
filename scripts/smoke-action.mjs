import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const example = (name) => path.join(root, 'examples', name);
const bundle = path.join(root, 'dist/action/index.js');

assert.ok(existsSync(bundle), '缺少 dist/action/index.js，请先执行 npm run build');

const issue = JSON.parse(readFileSync(example('issue-bug.json'), 'utf8'));
const recent = JSON.parse(readFileSync(example('recent-issues.json'), 'utf8')).issues;
const marker = '<!-- issue-triage-bot:v0.1.0 -->';

const state = {
  comments: [],
  nextId: 1,
  labels: [],
  calls: [],
};

function send(res, code, payload) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(payload === undefined ? '' : JSON.stringify(payload));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const route = url.pathname;
  let raw = '';
  req.on('data', (chunk) => { raw += chunk; });
  req.on('end', () => {
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch { /* ignored */ }
    state.calls.push({ method: req.method, path: route });

    if (req.method === 'GET' && route === '/repos/acme/report-kit/issues') {
      return send(res, 200, recent);
    }
    if (req.method === 'GET' && route === '/repos/acme/report-kit/issues/142/comments') {
      return send(res, 200, state.comments);
    }
    if (req.method === 'POST' && route === '/repos/acme/report-kit/issues/142/comments') {
      const comment = {
        id: state.nextId++,
        body: body.body,
        created_at: new Date().toISOString(),
        html_url: `https://github.com/acme/report-kit/issues/142#issuecomment-${state.nextId}`,
      };
      state.comments.push(comment);
      return send(res, 201, comment);
    }
    const commentRoute = /^\/repos\/acme\/report-kit\/issues\/comments\/(\d+)$/.exec(route);
    if (commentRoute && req.method === 'PATCH') {
      const found = state.comments.find((item) => item.id === Number(commentRoute[1]));
      if (!found) return send(res, 404, { message: 'comment not found' });
      found.body = body.body;
      return send(res, 200, found);
    }
    if (commentRoute && req.method === 'DELETE') {
      state.comments = state.comments.filter((item) => item.id !== Number(commentRoute[1]));
      return send(res, 204);
    }
    if (req.method === 'POST' && route === '/repos/acme/report-kit/issues/142/labels') {
      state.labels.push(...(body.labels ?? []));
      return send(res, 200, (body.labels ?? []).map((name) => ({ name })));
    }
    return send(res, 404, { message: `unmocked ${req.method} ${route}` });
  });
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();

const tmp = mkdtempSync(path.join(os.tmpdir(), 'issue-triage-action-'));
const eventPath = path.join(tmp, 'event.json');
const outputPath = path.join(tmp, 'output.txt');
writeFileSync(
  eventPath,
  JSON.stringify({
    action: 'opened',
    issue,
    repository: { full_name: 'acme/report-kit', owner: { login: 'acme' }, name: 'report-kit' },
  }),
  'utf8',
);

const baseEnv = {
  ...process.env,
  GITHUB_EVENT_NAME: 'issues',
  GITHUB_EVENT_PATH: eventPath,
  GITHUB_REPOSITORY: 'acme/report-kit',
  GITHUB_API_URL: `http://127.0.0.1:${port}`,
  GITHUB_OUTPUT: outputPath,
  'INPUT_GITHUB-TOKEN': 'smoke-token',
  INPUT_CONFIG: example('config.yml'),
  INPUT_PROVIDER: 'rules',
};
for (const key of ['OPENAI_API_KEY', 'DEEPSEEK_API_KEY', 'XAI_API_KEY']) delete baseEnv[key];
for (const key of Object.keys(baseEnv)) {
  if (key.startsWith('INPUT_') && !['INPUT_GITHUB-TOKEN', 'INPUT_CONFIG', 'INPUT_PROVIDER'].includes(key)) {
    delete baseEnv[key];
  }
}

function parseOutputs() {
  const text = readFileSync(outputPath, 'utf8');
  const outputs = {};
  const pattern = /^([^\s<]+)<<([^\n]+)\n([\s\S]*?)\n\2$/gm;
  let match;
  while ((match = pattern.exec(text)) !== null) outputs[match[1]] = match[3];
  return outputs;
}

async function runAction(extra = {}, eventOverride) {
  writeFileSync(outputPath, '', 'utf8');
  if (eventOverride) writeFileSync(eventPath, JSON.stringify(eventOverride), 'utf8');
  try {
    // Must be async: the parent process has to keep serving the mock API while
    // the child Action process is running (execFileSync would deadlock here).
    const { stdout } = await execFileAsync(process.execPath, [bundle], {
      cwd: root,
      encoding: 'utf8',
      env: { ...baseEnv, ...extra },
      maxBuffer: 8 * 1024 * 1024,
    });
    return { stdout, outputs: parseOutputs() };
  } catch (error) {
    throw new Error(
      `Action 运行失败（exit ${error.code}）\n--- stdout ---\n${error.stdout}\n--- stderr ---\n${error.stderr}`,
    );
  }
}

function count(method, pathMatch) {
  return state.calls.filter(
    (call) => call.method === method && call.path.includes(pathMatch),
  ).length;
}

let passed = 0;

async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

try {
  console.log('GitHub Action 冒烟检查（本地 mock GitHub API）：');

  let run;
  await check('首次运行：创建唯一汇总评论 + 写标签 + 输出', async () => {
    run = await runAction();
    assert.equal(run.outputs.type, 'bug');
    assert.equal(run.outputs.priority, 'P1');
    assert.equal(run.outputs['comment-action'], 'created');
    assert.equal(run.outputs['needs-follow-up'], 'true');
    assert.ok(run.outputs.labels.includes('kind/bug'));
    assert.ok(run.outputs.labels.includes('maybe-duplicate'));
    assert.ok(run.outputs.duplicates.includes('118'));
    assert.ok(!run.outputs.duplicates.includes('61'), '过期 Issue 不应出现在查重结果');
    assert.ok(JSON.parse(run.outputs['result-json']).summaryComment.includes('118'));
    assert.equal(state.comments.length, 1);
    assert.ok(state.comments[0].body.startsWith(marker));
    assert.ok(state.comments[0].body.includes('https://github.com/acme/report-kit/issues/118'));
    assert.ok(state.labels.includes('kind/bug') && state.labels.includes('prio/P1'));
    assert.equal(count('POST', '/issues/142/comments'), 1);
  });

  await check('重复运行：不新增评论，动作 skipped', async () => {
    const second = await runAction();
    assert.equal(second.outputs['comment-action'], 'skipped');
    assert.equal(state.comments.length, 1);
    assert.equal(count('POST', '/issues/142/comments'), 1);
    assert.equal(count('PATCH', '/issues/comments/'), 0);
  });

  await check('结果变化：原地 PATCH 更新而不是再发一条', async () => {
    const third = await runAction({ INPUT_THRESHOLD: '0.99' });
    assert.equal(third.outputs['comment-action'], 'updated');
    assert.equal(state.comments.length, 1);
    assert.equal(count('POST', '/issues/142/comments'), 1);
    assert.equal(count('PATCH', '/issues/comments/'), 1);
    assert.ok(!state.comments[0].body.includes('issues/118'), '阈值提高后重复项应消失');
  });

  await check('历史重复评论被清理，最终只保留一条', async () => {
    state.comments = [
      { id: 900, body: `${marker}\n旧内容 A`, created_at: '2026-11-01T00:00:00Z' },
      { id: 901, body: `${marker}\n旧内容 B`, created_at: '2026-11-02T00:00:00Z' },
    ];
    state.nextId = 1000;
    state.calls = [];
    const fourth = await runAction();
    assert.equal(fourth.outputs['comment-action'], 'updated');
    assert.equal(state.comments.length, 1);
    assert.equal(state.comments[0].id, 900);
    assert.equal(count('DELETE', '/issues/comments/'), 1);
    assert.match(fourth.stdout, /清理历史重复 1 条/);
  });

  await check('非 issues 事件直接跳过，不写任何内容', async () => {
    state.calls = [];
    const skipped = await runAction({ GITHUB_EVENT_NAME: 'push' });
    assert.match(skipped.stdout, /跳过/);
    assert.equal(count('POST', '/comments'), 0);
    assert.equal(count('POST', '/labels'), 0);
  });

  await check('Pull Request 事件跳过（payload.issue 带 pull_request）', async () => {
    state.calls = [];
    const prEvent = {
      action: 'opened',
      issue: { ...issue, pull_request: { url: 'https://api.github.com/repos/acme/report-kit/pulls/142' } },
      repository: { full_name: 'acme/report-kit' },
    };
    const skipped = await runAction({ GITHUB_EVENT_NAME: 'issues' }, prEvent);
    assert.match(skipped.stdout, /跳过：该对象是 Pull Request/);
    assert.equal(count('POST', '/comments'), 0);
  });

  console.log(`Action 冒烟：全部通过（${passed} 项）`);
} finally {
  server.close();
  rmSync(tmp, { recursive: true, force: true });
}
