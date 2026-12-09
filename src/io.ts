import { readFile } from 'node:fs/promises';
import type { Issue, RecentIssue } from './types';

export class InputError extends Error {
  constructor(message: string) {
    super(`输入错误：${message}`);
    this.name = 'InputError';
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, path: string, allowEmpty = false): string {
  if (typeof value !== 'string') {
    throw new InputError(`${path} 必须是字符串，实际为 ${JSON.stringify(value)}`);
  }
  if (!allowEmpty && value.trim().length === 0) {
    throw new InputError(`${path} 不能为空`);
  }
  return value;
}

function requireIsoDate(value: unknown, path: string): string {
  const text = requireString(value, path);
  if (!Number.isFinite(Date.parse(text))) {
    throw new InputError(`${path} 不是有效的 ISO 时间：${text}`);
  }
  return text;
}

/** Validate and normalise an issue from a local file or the GitHub API. */
export function parseIssue(value: unknown, label = 'issue'): Issue {
  if (!isObject(value)) throw new InputError(`${label} 必须是对象`);
  const number = value.number;
  if (typeof number !== 'number' || !Number.isInteger(number) || number <= 0) {
    throw new InputError(`${label}.number 必须是正整数`);
  }
  const rawBody = value.body;
  const body = rawBody === null || rawBody === undefined ? '' : requireString(rawBody, `${label}.body`, true);
  const state = value.state === 'open' || value.state === 'closed' ? value.state : undefined;
  const user = isObject(value.user) && typeof value.user.login === 'string'
    ? { login: value.user.login }
    : undefined;
  const labels: Array<string | { name?: string }> = [];
  if (Array.isArray(value.labels)) {
    for (const item of value.labels) {
      if (typeof item === 'string') labels.push(item);
      else if (isObject(item) && typeof item.name === 'string') labels.push({ name: item.name });
    }
  }
  return {
    number,
    title: requireString(value.title, `${label}.title`),
    body,
    html_url: requireString(value.html_url, `${label}.html_url`),
    created_at: requireIsoDate(value.created_at, `${label}.created_at`),
    ...(state ? { state } : {}),
    ...(user ? { user } : {}),
    ...(labels.length > 0 ? { labels } : {}),
    ...(value.pull_request !== undefined ? { pull_request: value.pull_request } : {}),
  };
}

export function parseRecentIssue(value: unknown, label: string): RecentIssue {
  if (!isObject(value)) throw new InputError(`${label} 必须是对象`);
  const number = value.number;
  if (typeof number !== 'number' || !Number.isInteger(number) || number <= 0) {
    throw new InputError(`${label}.number 必须是正整数`);
  }
  const state = value.state === 'open' || value.state === 'closed' ? value.state : undefined;
  return {
    number,
    title: requireString(value.title, `${label}.title`),
    html_url: requireString(value.html_url, `${label}.html_url`),
    created_at: requireIsoDate(value.created_at, `${label}.created_at`),
    ...(state ? { state } : {}),
    ...(value.pull_request !== undefined ? { pull_request: value.pull_request } : {}),
  };
}

export function parseRecentIssues(value: unknown): RecentIssue[] {
  const list = isObject(value) && 'issues' in value ? value.issues : value;
  if (!Array.isArray(list)) {
    throw new InputError('recentIssues 必须是数组，或包含 issues 数组的对象');
  }
  return list.map((item, index) => parseRecentIssue(item, `recentIssues[${index}]`));
}

async function readJson(path: string): Promise<unknown> {
  let source: string;
  try {
    source = await readFile(path, 'utf8');
  } catch (error) {
    throw new InputError(`无法读取 ${path}：${(error as Error).message}`);
  }
  try {
    return JSON.parse(source) as unknown;
  } catch (error) {
    throw new InputError(`${path} 不是合法 JSON：${(error as Error).message}`);
  }
}

/**
 * `--input` accepts either a bare issue object or a bundle
 * `{ "issue": {...}, "recentIssues": [...] }`; `--recent` overrides the bundle.
 */
export async function loadLocalInput(
  inputPath: string,
  recentPath?: string,
): Promise<{ issue: Issue; recent: RecentIssue[] }> {
  const raw = await readJson(inputPath);
  const isBundle = isObject(raw) && 'issue' in raw;
  const issue = parseIssue(isBundle ? (raw as Record<string, unknown>).issue : raw, 'issue');

  let recent: RecentIssue[] = [];
  if (recentPath) {
    recent = parseRecentIssues(await readJson(recentPath));
  } else if (isBundle && (raw as Record<string, unknown>).recentIssues !== undefined) {
    recent = parseRecentIssues((raw as Record<string, unknown>).recentIssues);
  }
  return { issue, recent };
}
