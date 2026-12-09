import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, mergeConfig } from '../src/config';
import { createProvider } from '../src/providers';
import { createLLMProvider, LLM_PRESETS, parseDraft } from '../src/providers/llm';
import { createRulesProvider } from '../src/providers/rules';

afterEach(() => vi.unstubAllGlobals());

const validContent = JSON.stringify({
  type: 'bug',
  priority: 'P1',
  confidence: 0.88,
  typeReason: '标题与正文都描述崩溃',
  priorityReason: '崩溃影响核心导出功能',
});

function chatResponse(content: string, status = 200): Response {
  return new Response(
    JSON.stringify(status === 200 ? { choices: [{ message: { content } }] } : { message: 'error' }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

describe('规则 Provider', () => {
  it('离线产出结构化 draft', async () => {
    const provider = createRulesProvider(DEFAULT_CONFIG);
    const outcome = await provider.analyze({ title: 'App crashes on export', body: 'It just crashes.' });
    expect(provider.name).toBe('rules');
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.draft.type).toBe('bug');
    expect(outcome.draft.priority).toBe('P1');
    expect(outcome.draft.typeReason.length).toBeGreaterThan(10);
  });

  it('createProvider 默认选择规则模式', () => {
    expect(createProvider(DEFAULT_CONFIG).name).toBe('rules');
  });

  it('createProvider 按配置选择模型后端', () => {
    expect(createProvider(mergeConfig({ provider: 'deepseek' }), {}).name).toBe('deepseek');
  });
});

describe('parseDraft', () => {
  it('解析合法 JSON', () => {
    const draft = parseDraft(validContent);
    expect(draft?.type).toBe('bug');
    expect(draft?.priority).toBe('P1');
    expect(draft?.confidence).toBe(0.88);
  });

  it('容忍 markdown 围栏与前后说明文字', () => {
    const draft = parseDraft(`Here is the result:\n\`\`\`json\n${validContent}\n\`\`\`\nThanks`);
    expect(draft?.type).toBe('bug');
  });

  it('修正越界置信度', () => {
    const draft = parseDraft(validContent.replace('0.88', '9'));
    expect(draft?.confidence).toBe(1);
  });

  it('拒绝非法 JSON / 非法枚举 / 缺失理由', () => {
    expect(parseDraft('not json at all')).toBeNull();
    expect(parseDraft(validContent.replace('"bug"', '"unknown"'))).toBeNull();
    expect(parseDraft(validContent.replace('"P1"', '"P9"'))).toBeNull();
    expect(parseDraft(validContent.replace('标题与正文都描述崩溃', ''))).toBeNull();
    expect(parseDraft(validContent.replace('崩溃影响核心导出功能', ''))).toBeNull();
  });
});

describe('OpenAI 兼容 Provider', () => {
  it('四家预设都有 endpoint 与默认模型', () => {
    expect(Object.keys(LLM_PRESETS)).toEqual(['openai', 'deepseek', 'grok', 'ollama']);
    for (const preset of Object.values(LLM_PRESETS)) {
      expect(preset.baseUrl).toMatch(/^https?:\/\//);
      expect(preset.defaultModel.length).toBeGreaterThan(0);
    }
    expect(LLM_PRESETS.ollama.apiKeyEnv).toBe('');
  });

  it('缺少 API Key 时不发请求，直接回退', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const provider = createLLMProvider('openai', DEFAULT_CONFIG, {});
    const outcome = await provider.analyze({ title: 'Crash', body: '' });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.warning).toContain('OPENAI_API_KEY');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Ollama 无需 Key 且能解析模型输出', async () => {
    let captured: { url: string; headers: Record<string, string>; body: string } | undefined;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      captured = {
        url,
        headers: init.headers as Record<string, string>,
        body: String(init.body),
      };
      return chatResponse(validContent);
    }));
    const provider = createLLMProvider('ollama', DEFAULT_CONFIG, {});
    const outcome = await provider.analyze({ title: 'Crash', body: 'stack trace' });
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.draft.type).toBe('bug');
    expect(captured?.url).toContain('11434/v1/chat/completions');
    expect(captured?.headers.Authorization).toBeUndefined();
    expect(JSON.parse(captured?.body ?? '{}').model).toBe('llama3.1');
  });

  it('带 Key 时发送 Authorization，模型名与地址可覆盖', async () => {
    let captured: { url: string; headers: Record<string, string>; body: string } | undefined;
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      captured = { url, headers: init.headers as Record<string, string>, body: String(init.body) };
      return chatResponse(validContent);
    }));
    const config = mergeConfig({
      provider: 'openai',
      llm: {
        model: 'gpt-4.1-mini',
        baseUrl: 'https://proxy.example.com/v1/',
        apiKeyEnv: 'CUSTOM_KEY',
      },
    });
    const provider = createLLMProvider('openai', config, { CUSTOM_KEY: 'secret' });
    const outcome = await provider.analyze({ title: 'Crash', body: '' });
    expect(outcome.ok).toBe(true);
    expect(captured?.url).toBe('https://proxy.example.com/v1/chat/completions');
    expect(captured?.headers.Authorization).toBe('Bearer secret');
    expect(JSON.parse(captured?.body ?? '{}').model).toBe('gpt-4.1-mini');
  });

  it('HTTP 错误 / 结构异常 / 网络异常 / 非法输出都安全回退', async () => {
    const cases: Array<[() => Promise<Response>, RegExp]> = [
      [async () => chatResponse('', 500), /HTTP 500/],
      [async () => new Response(JSON.stringify({ unexpected: true }), { status: 200 }), /结构异常/],
      [async () => { throw new Error('ECONNREFUSED'); }, /调用失败/],
      [async () => chatResponse('{"type":"bug"}'), /不符合约定/],
    ];
    for (const [fetchImpl, pattern] of cases) {
      vi.stubGlobal('fetch', vi.fn(fetchImpl));
      const provider = createLLMProvider('ollama', DEFAULT_CONFIG, {});
      const outcome = await provider.analyze({ title: 'Crash', body: '' });
      expect(outcome.ok).toBe(false);
      if (!outcome.ok) expect(outcome.warning).toMatch(pattern);
    }
  });

  it('apiKeyEnv 可自定义', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const config = mergeConfig({ llm: { apiKeyEnv: 'MY_LLM_KEY' } });
    const outcome = await createLLMProvider('grok', config, {}).analyze({ title: 'x', body: '' });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.warning).toContain('MY_LLM_KEY');
  });
});
