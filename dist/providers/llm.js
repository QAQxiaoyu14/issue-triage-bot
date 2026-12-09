"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LLM_PRESETS = void 0;
exports.parseDraft = parseDraft;
exports.createLLMProvider = createLLMProvider;
const types_1 = require("../types");
const text_1 = require("../text");
/**
 * All four backends speak the OpenAI-compatible chat completions protocol,
 * so one transport covers them. Override model/baseUrl/apiKeyEnv in config.
 */
exports.LLM_PRESETS = {
    openai: {
        baseUrl: 'https://api.openai.com/v1',
        defaultModel: 'gpt-4o-mini',
        apiKeyEnv: 'OPENAI_API_KEY',
    },
    deepseek: {
        baseUrl: 'https://api.deepseek.com/v1',
        defaultModel: 'deepseek-chat',
        apiKeyEnv: 'DEEPSEEK_API_KEY',
    },
    grok: {
        baseUrl: 'https://api.x.ai/v1',
        defaultModel: 'grok-3-mini',
        apiKeyEnv: 'XAI_API_KEY',
    },
    ollama: {
        baseUrl: 'http://localhost:11434/v1',
        defaultModel: 'llama3.1',
        apiKeyEnv: '',
    },
};
const SYSTEM_PROMPT = [
    'You are a GitHub issue triage assistant for an open source project.',
    'Reply with exactly ONE JSON object and nothing else (no markdown, no prose):',
    '{"type":"bug|feature|docs|question|chore","priority":"P0|P1|P2|P3","confidence":0.0,"typeReason":"...","priorityReason":"..."}',
    'Meaning of type: bug=defect, feature=new capability, docs=documentation, question=usage question, chore=maintenance/CI/deps.',
    'Meaning of priority: P0=data loss/security/total outage; P1=crash/regression/blocker;',
    'P2=functional defect with a workaround; P3=docs/cosmetic/minor.',
    'confidence must be a number between 0 and 1.',
    'Both reasons must be non-empty, specific, and written in the same language as the issue.',
    'Do not invent facts that are not in the issue title or body.',
].join(' ');
function extractContent(payload) {
    if (!payload || typeof payload !== 'object')
        return null;
    const choices = payload.choices;
    if (!Array.isArray(choices))
        return null;
    const first = choices[0];
    if (!first || typeof first !== 'object')
        return null;
    const message = first.message;
    if (!message || typeof message !== 'object')
        return null;
    const content = message.content;
    return typeof content === 'string' ? content : null;
}
/** Parse and validate the model's JSON. Invalid output => null => rules fallback. */
function parseDraft(content) {
    const stripped = content
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/```\s*$/, '')
        .trim();
    const start = stripped.indexOf('{');
    const end = stripped.lastIndexOf('}');
    if (start < 0 || end <= start)
        return null;
    let parsed;
    try {
        parsed = JSON.parse(stripped.slice(start, end + 1));
    }
    catch {
        return null;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
        return null;
    const obj = parsed;
    const rawType = obj.type;
    const rawPriority = obj.priority;
    if (typeof rawType !== 'string' || !types_1.ISSUE_TYPES.includes(rawType)) {
        return null;
    }
    if (typeof rawPriority !== 'string' ||
        !types_1.PRIORITY_LEVELS.includes(rawPriority)) {
        return null;
    }
    const typeReason = typeof obj.typeReason === 'string' ? obj.typeReason.trim() : '';
    const priorityReason = typeof obj.priorityReason === 'string' ? obj.priorityReason.trim() : '';
    if (!typeReason || !priorityReason)
        return null;
    const rawConfidence = obj.confidence;
    const confidence = typeof rawConfidence === 'number' && Number.isFinite(rawConfidence)
        ? Math.min(1, Math.max(0, rawConfidence))
        : 0.7;
    return {
        type: rawType,
        priority: rawPriority,
        confidence,
        typeReason,
        priorityReason,
    };
}
function createLLMProvider(name, config, env = process.env) {
    const preset = exports.LLM_PRESETS[name];
    const model = config.llm.model.trim() || preset.defaultModel;
    const baseUrl = (config.llm.baseUrl.trim() || preset.baseUrl).replace(/\/+$/, '');
    const keyEnv = config.llm.apiKeyEnv.trim() || preset.apiKeyEnv;
    const apiKey = keyEnv ? (env[keyEnv] ?? '').trim() : '';
    const keyMissing = keyEnv.length > 0 && apiKey.length === 0;
    const label = `${name} (${model})`;
    return {
        name,
        async analyze({ title, body }) {
            if (keyMissing) {
                return {
                    ok: false,
                    warning: `未设置环境变量 ${keyEnv}，${label} 不可用，已回退到纯规则模式`,
                };
            }
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), config.llm.timeoutMs);
            try {
                const response = await fetch(`${baseUrl}/chat/completions`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
                    },
                    body: JSON.stringify({
                        model,
                        temperature: config.llm.temperature,
                        messages: [
                            { role: 'system', content: SYSTEM_PROMPT },
                            {
                                role: 'user',
                                content: `Issue title: ${title}\n\nIssue body:\n${(0, text_1.truncate)(body, 8000) || '(empty body)'}`,
                            },
                        ],
                    }),
                    signal: controller.signal,
                });
                if (!response.ok) {
                    const detail = (0, text_1.truncate)((await response.text()).replace(/\s+/g, ' '), 200);
                    return {
                        ok: false,
                        warning: `${label} 返回 HTTP ${response.status}：${detail}；已回退到纯规则模式`,
                    };
                }
                const content = extractContent(await response.json());
                if (!content) {
                    return { ok: false, warning: `${label} 返回内容为空或结构异常，已回退到纯规则模式` };
                }
                const draft = parseDraft(content);
                if (!draft) {
                    return { ok: false, warning: `${label} 返回内容不符合约定的 JSON，已回退到纯规则模式` };
                }
                return { ok: true, draft };
            }
            catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                return {
                    ok: false,
                    warning: `${label} 调用失败（${(0, text_1.truncate)(message, 160)}），已回退到纯规则模式`,
                };
            }
            finally {
                clearTimeout(timer);
            }
        },
    };
}
//# sourceMappingURL=llm.js.map