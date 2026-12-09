#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import { Command } from 'commander';
import { stringify as stringifyYaml } from 'yaml';
import { loadConfig, type ConfigOverrides } from './config';
import { createProvider, LLM_PRESETS } from './providers';
import { triageIssue } from './analyzer';
import { GitHubClient } from './github';
import { InputError, loadLocalInput } from './io';
import { VERSION } from './version';
import type { Issue, ProviderName, RecentIssue, TriageResult } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

interface AnalyzeOptions {
  input?: string;
  recent?: string;
  repo?: string;
  issue?: string;
  config?: string;
  provider?: string;
  model?: string;
  baseUrl?: string;
  apiKeyEnv?: string;
  windowDays?: string;
  threshold?: string;
  token?: string;
  format?: string;
  out?: string;
  apply?: boolean;
}

function parseRepo(value: string): { owner: string; repo: string } {
  const match = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(value.trim());
  const owner = match?.[1];
  const repo = match?.[2];
  if (!owner || !repo) {
    throw new InputError(`--repo 必须写成 owner/repo 形式，实际为 ${value}`);
  }
  return { owner, repo };
}

function parseInteger(value: string, field: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new InputError(`${field} 必须是正整数，实际为 ${value}`);
  }
  return parsed;
}

function formatResult(result: TriageResult, format: string): string {
  if (format === 'json') return JSON.stringify(result, null, 2);
  if (format === 'markdown') return result.summaryComment;
  throw new InputError(`--format 只支持 json 或 markdown，实际为 ${format}`);
}

async function runAnalyze(options: AnalyzeOptions): Promise<void> {
  const overrides: ConfigOverrides = {};
  if (options.provider !== undefined) overrides.provider = options.provider as ProviderName;
  if (options.model !== undefined) overrides.model = options.model;
  if (options.baseUrl !== undefined) overrides.baseUrl = options.baseUrl;
  if (options.apiKeyEnv !== undefined) overrides.apiKeyEnv = options.apiKeyEnv;
  if (options.windowDays !== undefined) {
    overrides.windowDays = parseInteger(options.windowDays, '--window-days');
  }
  if (options.threshold !== undefined) overrides.threshold = Number(options.threshold);

  const config = await loadConfig(options.config, overrides);
  const repo = options.repo ? parseRepo(options.repo) : undefined;
  const client = repo
    ? new GitHubClient({
        owner: repo.owner,
        repo: repo.repo,
        ...(options.token || process.env.GITHUB_TOKEN
          ? { token: options.token ?? process.env.GITHUB_TOKEN }
          : {}),
      })
    : undefined;

  let issue: Issue;
  let recent: RecentIssue[];

  if (client && options.issue !== undefined) {
    issue = await client.getIssue(parseInteger(options.issue, '--issue'));
    recent = await client.listRecentIssues(new Date(Date.now() - config.dedup.windowDays * DAY_MS));
  } else if (options.input) {
    ({ issue, recent } = await loadLocalInput(options.input, options.recent));
  } else {
    throw new InputError(
      '需要 --input <文件>，或同时提供 --repo <owner/repo> 与 --issue <number>',
    );
  }

  const provider = createProvider(config);
  const result = await triageIssue(issue, recent, config, provider);
  const output = formatResult(result, options.format ?? 'markdown');

  if (options.out) {
    await writeFile(options.out, output.endsWith('\n') ? output : `${output}\n`, 'utf8');
  }
  console.log(output);

  if (options.apply) {
    if (!client) {
      throw new InputError('--apply 需要 --repo <owner/repo> 指定目标仓库');
    }
    if (config.comment.applyLabels) {
      await client.addLabels(issue.number, result.labels);
    }
    if (config.comment.enabled) {
      const upsert = await client.upsertSingleComment(
        issue.number,
        config.comment.marker,
        result.summaryComment,
      );
      console.error(
        `[apply] 标签 ${result.labels.length} 个；评论 ${upsert.action}（id=${upsert.commentId}，清理历史重复 ${upsert.removedDuplicates} 条）`,
      );
    } else {
      console.error('[apply] 配置中 comment.enabled=false，跳过评论写入');
    }
  }

  console.error(
    `[info] #${issue.number} 分析完成：${result.classification.type} / ${result.priority.level} / 疑似重复 ${result.duplicates.length} 条 / 需要追问 ${result.quality.needsFollowUp ? '是' : '否'}`,
  );
}

export async function main(argv: string[] = process.argv): Promise<void> {
  const program = new Command();
  program
    .name('issue-triage-bot')
    .description('给开源维护者自动分流 GitHub Issue：分类、定级、打标签、追问、查重')
    .version(VERSION, '-V, --version');

  program
    .command('analyze')
    .description('分析一个 Issue，输出结构化结果与建议评论')
    .option('--input <path>', '本地 Issue JSON，或含 issue + recentIssues 的 bundle')
    .option('--recent <path>', '最近 Issue 列表 JSON（用于查重）')
    .option('--repo <owner/repo>', '从 GitHub 读取 Issue，例如 acme/report-kit')
    .option('--issue <number>', '与 --repo 配合使用的 Issue 编号')
    .option('--config <path>', 'YAML 配置文件路径')
    .option('--provider <name>', 'rules | openai | deepseek | grok | ollama')
    .option('--model <name>', '覆盖模型名')
    .option('--base-url <url>', '覆盖 OpenAI 兼容接口地址')
    .option('--api-key-env <name>', '覆盖读取 API Key 的环境变量名')
    .option('--window-days <n>', '查重时间窗口（天）')
    .option('--threshold <n>', '查重相似度阈值（0-1）')
    .option('--token <token>', 'GitHub Token（也可使用 GITHUB_TOKEN 环境变量）')
    .option('--format <format>', 'json | markdown，默认 markdown', 'markdown')
    .option('--out <path>', '把输出同时写入文件')
    .option('--apply', '把标签与唯一汇总评论写回 GitHub', false)
    .action(async (rawOptions: AnalyzeOptions) => {
      await runAnalyze(rawOptions);
    });

  program
    .command('validate-config')
    .description('校验并打印合并后的完整配置')
    .option('--config <path>', 'YAML 配置文件路径')
    .action(async (rawOptions: { config?: string }) => {
      const config = await loadConfig(rawOptions.config);
      console.log(
        `配置有效：provider=${config.provider}，查重窗口=${config.dedup.windowDays} 天，阈值=${config.dedup.threshold}`,
      );
      console.log(stringifyYaml(config));
    });

  program
    .command('providers')
    .description('列出内置的模型后端预设')
    .action(() => {
      const rows = Object.entries(LLM_PRESETS).map(([name, preset]) => ({
        provider: name,
        baseUrl: preset.baseUrl,
        model: preset.defaultModel,
        apiKeyEnv: preset.apiKeyEnv || '(无需 Key)',
      }));
      rows.push({ provider: 'rules', baseUrl: '(离线)', model: '(规则引擎)', apiKeyEnv: '(无需 Key)' });
      for (const row of rows) {
        console.log(
          `${row.provider.padEnd(10)} ${row.baseUrl.padEnd(34)} ${row.model.padEnd(16)} ${row.apiKeyEnv}`,
        );
      }
    });

  await program.parseAsync(argv);
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(`错误：${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
