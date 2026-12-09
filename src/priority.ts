import { PRIORITY_LEVELS, type Config, type IssueType, type PriorityLevel, type PriorityResult, type PriorityRule } from './types';
import { containsKeyword } from './classify';
import { normalizeText } from './text';

export interface BuiltinPriorityRule extends PriorityRule {
  /** Hard signals cannot be overridden by an LLM suggestion. */
  hard: boolean;
}

const SEVERITY: Record<PriorityLevel, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };

export const BUILTIN_PRIORITY_RULES: BuiltinPriorityRule[] = [
  {
    level: 'P0',
    hard: true,
    keywords: [
      'data loss', 'data corruption', '数据丢失', '数据损坏', 'security vulnerability',
      'rce', 'remote code execution', 'sql injection', '认证绕过', '越权',
      'production down', '线上故障', '服务不可用', '所有用户', 'all users',
    ],
    reason: '数据安全或线上服务整体不可用，需要立即处理',
  },
  {
    level: 'P0',
    hard: true,
    keywords: ['cve', 'security advisory', 'xss', 'csrf', 'token leak', '密钥泄露', '漏洞'],
    reason: '涉及安全漏洞，需要立即评估影响面',
  },
  {
    level: 'P1',
    hard: true,
    keywords: [
      'crash', 'crashes', 'crashed', 'panic', 'segfault', '崩溃', '闪退',
      'regression', '回归', 'blocker', 'blocking', '阻断', 'hang', 'freeze',
      '卡死', 'cannot start', '无法启动', 'cannot install', '安装失败',
    ],
    reason: '核心功能崩溃、回归或阻断性问题，影响正常使用',
  },
  {
    level: 'P1',
    hard: true,
    keywords: ['memory leak', '内存泄漏', 'deadlock', '死锁', 'infinite loop', '死循环', 'data race'],
    reason: '稳定性问题，影响会随时间恶化',
  },
  {
    level: 'P2',
    hard: false,
    keywords: ['error', 'exception', '报错', '异常', 'fail', 'fails', 'failed', '失败', 'incorrect', 'wrong', '错误', '不符预期', 'broken', '不生效'],
    reason: '明确的功能缺陷，通常存在绕过方式',
  },
  {
    level: 'P3',
    hard: false,
    keywords: ['typo', '错别字', 'docs', 'documentation', '文档', 'cosmetic', '样式', '排版', '拼写'],
    reason: '文档或外观类问题，影响范围有限',
  },
];

interface CandidateRule extends PriorityRule {
  hard: boolean;
  custom: boolean;
}

/** Deterministic priority engine; custom rules from config always take precedence. */
export function prioritizeByRules(
  title: string,
  body: string,
  type: IssueType,
  config: Config,
): PriorityResult {
  const normalized = normalizeText(`${title} ${body}`);
  const baseline = config.priority.base[type];
  let level: PriorityLevel = baseline;
  let hardSignal = false;
  const matchedRules: string[] = [];

  const candidates: CandidateRule[] = [
    ...config.priority.rules.map((rule) => ({ ...rule, hard: true, custom: true })),
    ...BUILTIN_PRIORITY_RULES.map((rule) => ({ ...rule, custom: false })),
  ];

  for (const rule of candidates) {
    const hit = rule.keywords
      .filter((keyword) => containsKeyword(normalized, keyword))
      .map((keyword) => normalizeText(keyword));
    if (hit.length === 0) continue;
    matchedRules.push(
      `${rule.custom ? '自定义' : '内置'}${rule.hard ? '硬信号' : '软信号'}「${hit.join('、')}」→ ${rule.level}：${rule.reason}`,
    );
    if (rule.hard) hardSignal = true;
    if (SEVERITY[rule.level] < SEVERITY[level]) level = rule.level;
  }

  const reason =
    matchedRules.length === 0
      ? `未命中任何优先级规则，按 ${type} 类型的基线优先级 ${baseline} 判定。`
      : `${matchedRules.join('；')}。取最高严重度 ${level}（${type} 类型基线为 ${baseline}）。`;

  return { level, reason, matchedRules, hardSignal };
}

export function isMoreSevere(a: PriorityLevel, b: PriorityLevel): boolean {
  return SEVERITY[a] < SEVERITY[b];
}

export function isValidPriorityLevel(value: unknown): value is PriorityLevel {
  return typeof value === 'string' && (PRIORITY_LEVELS as readonly string[]).includes(value);
}
