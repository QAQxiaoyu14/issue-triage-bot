import {
  ISSUE_TYPES,
  PRIORITY_LEVELS,
  type AnalysisDraft,
  type AnalysisProvider,
  type ClassificationResult,
  type Config,
  type Issue,
  type IssueType,
  type PriorityLevel,
  type PriorityResult,
  type RecentIssue,
  type TriageResult,
} from './types';
import { classifyByRules } from './classify';
import { prioritizeByRules } from './priority';
import { assessQuality } from './quality';
import { findDuplicates } from './dedup';
import { buildLabels } from './labels';
import { renderFollowUpComment, renderSummaryComment, type TriageCore } from './comment';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeType(value: string, fallback: IssueType): IssueType {
  return (ISSUE_TYPES as readonly string[]).includes(value) ? (value as IssueType) : fallback;
}

function normalizeLevel(value: string, fallback: PriorityLevel): PriorityLevel {
  return (PRIORITY_LEVELS as readonly string[]).includes(value)
    ? (value as PriorityLevel)
    : fallback;
}

/**
 * Priority resolution order:
 * 1. rules mode / model unavailable -> deterministic rules
 * 2. a hard signal (security, data loss, crash, custom rule) -> rules win
 * 3. otherwise -> the model's suggestion, with the rule baseline recorded
 */
function resolvePriority(
  ruleResult: PriorityResult,
  draft: AnalysisDraft | null,
  providerName: string,
  warnings: string[],
): PriorityResult {
  if (providerName === 'rules' || draft === null) return ruleResult;
  const suggested = normalizeLevel(draft.priority, ruleResult.level);

  if (ruleResult.hardSignal) {
    if (suggested !== ruleResult.level) {
      warnings.push(
        `模型建议 ${suggested}，但优先级规则命中硬信号，按配置保留 ${ruleResult.level}`,
      );
    }
    return ruleResult;
  }

  if (suggested === ruleResult.level) {
    return {
      ...ruleResult,
      reason: `${ruleResult.reason} 模型判断一致：${draft.priorityReason}`,
    };
  }

  return {
    level: suggested,
    reason: `模型判定 ${suggested}：${draft.priorityReason}；规则基线为 ${ruleResult.level}（未命中硬信号），因此采用模型判定。`,
    matchedRules: [`模型建议 ${suggested}`, ...ruleResult.matchedRules],
    hardSignal: false,
  };
}

/** Run the complete triage pipeline for one issue. */
export async function triageIssue(
  issue: Issue,
  recent: readonly RecentIssue[],
  config: Config,
  provider: AnalysisProvider,
  now: Date = new Date(),
): Promise<TriageResult> {
  const body = issue.body ?? '';
  const outcome = await provider.analyze({ title: issue.title, body });
  const warnings: string[] = [];
  const rulesClassification = classifyByRules(issue.title, body, config);

  let classification: ClassificationResult;
  let draft: AnalysisDraft | null = null;

  if (outcome.ok) {
    draft = outcome.draft;
    const type = normalizeType(draft.type, rulesClassification.type);
    classification = {
      type,
      confidence: clamp(Number.isFinite(draft.confidence) ? draft.confidence : 0.7, 0, 1),
      reason: draft.typeReason.trim() || rulesClassification.reason,
      source: provider.name === 'rules' ? 'rules' : 'llm',
    };
    if (provider.name !== 'rules' && type !== rulesClassification.type) {
      warnings.push(
        `模型判定为 ${type}，规则判定为 ${rulesClassification.type}；已采用模型判定。规则依据：${rulesClassification.reason}`,
      );
    }
  } else {
    classification = rulesClassification;
    warnings.push(outcome.warning);
  }

  const rulePriority = prioritizeByRules(issue.title, body, classification.type, config);
  const priority = resolvePriority(rulePriority, draft, provider.name, warnings);
  const quality = assessQuality(issue.title, body, classification.type, config);
  const duplicates = findDuplicates(issue, recent, config, now);
  const labels = buildLabels(classification, priority, quality, duplicates, config);
  const followUpComment =
    quality.needsFollowUp && config.quality.followUpEnabled
      ? renderFollowUpComment(quality)
      : null;

  const core: TriageCore = {
    issue: {
      number: issue.number,
      title: issue.title,
      html_url: issue.html_url,
    },
    analyzedAt: now.toISOString(),
    provider: provider.name,
    classification,
    priority,
    labels,
    quality,
    duplicates,
    followUpComment,
    warnings,
  };

  return { ...core, summaryComment: renderSummaryComment(core, config) };
}
