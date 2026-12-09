"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.readActionContext = readActionContext;
exports.run = run;
const node_fs_1 = require("node:fs");
const core = __importStar(require("@actions/core"));
const config_1 = require("./config");
const providers_1 = require("./providers");
const analyzer_1 = require("./analyzer");
const github_1 = require("./github");
const io_1 = require("./io");
const DAY_MS = 24 * 60 * 60 * 1000;
const HANDLED_ACTIONS = new Set(['opened', 'edited', 'reopened']);
/**
 * Read the standard GitHub Actions event context directly. This avoids pulling
 * in an HTTP client just to parse GITHUB_EVENT_PATH, and keeps the action's
 * runtime dependency surface small.
 */
function readActionContext() {
    const eventPath = process.env.GITHUB_EVENT_PATH;
    if (!eventPath) {
        throw new Error('GITHUB_EVENT_PATH 未设置：Action 入口只能在 GitHub Actions 环境中运行');
    }
    let payload;
    try {
        payload = JSON.parse((0, node_fs_1.readFileSync)(eventPath, 'utf8'));
    }
    catch (error) {
        throw new Error(`无法读取事件文件 ${eventPath}：${error.message}`);
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new Error('事件文件内容必须是 JSON 对象');
    }
    const repository = payload.repository;
    const fullName = repository && typeof repository === 'object' && !Array.isArray(repository)
        ? repository.full_name
        : undefined;
    const slug = process.env.GITHUB_REPOSITORY ??
        (typeof fullName === 'string' ? fullName : undefined);
    const match = slug ? /^([^/\s]+)\/([^/\s]+)$/.exec(slug) : null;
    const owner = match?.[1];
    const repo = match?.[2];
    if (!owner || !repo) {
        throw new Error('无法确定仓库：请设置 GITHUB_REPOSITORY 或提供 repository.full_name');
    }
    return {
        eventName: process.env.GITHUB_EVENT_NAME ?? '',
        payload,
        owner,
        repo,
    };
}
function optionalInput(name) {
    const value = core.getInput(name);
    return value.trim().length > 0 ? value : undefined;
}
function boolInput(name, fallback) {
    if (optionalInput(name) === undefined)
        return fallback;
    return core.getBooleanInput(name);
}
async function run() {
    const ctx = readActionContext();
    if (ctx.eventName !== 'issues') {
        core.info(`跳过：本 Action 只处理 issues 事件，当前为 ${ctx.eventName}`);
        return;
    }
    const eventAction = typeof ctx.payload.action === 'string' ? ctx.payload.action : '';
    if (!HANDLED_ACTIONS.has(eventAction)) {
        core.info(`跳过：不处理 issues.${eventAction} 事件（只处理 opened / edited / reopened）`);
        return;
    }
    if (!ctx.payload.issue) {
        core.setFailed('issues 事件中没有 issue 对象');
        return;
    }
    const issue = (0, io_1.parseIssue)(ctx.payload.issue, 'event.issue');
    if (issue.pull_request) {
        core.info('跳过：该对象是 Pull Request，不是 Issue');
        return;
    }
    if (issue.state === 'closed') {
        core.info('跳过：Issue 已关闭');
        return;
    }
    const token = core.getInput('github-token');
    if (!token) {
        throw new Error('缺少 github-token，请在 workflow 中传入 secrets.GITHUB_TOKEN');
    }
    const overrides = {};
    const provider = optionalInput('provider');
    if (provider !== undefined)
        overrides.provider = provider;
    const model = optionalInput('model');
    if (model !== undefined)
        overrides.model = model;
    const baseUrl = optionalInput('base-url');
    if (baseUrl !== undefined)
        overrides.baseUrl = baseUrl;
    const apiKeyEnv = optionalInput('api-key-env');
    if (apiKeyEnv !== undefined)
        overrides.apiKeyEnv = apiKeyEnv;
    const windowDays = optionalInput('window-days');
    if (windowDays !== undefined)
        overrides.windowDays = Number(windowDays);
    const threshold = optionalInput('threshold');
    if (threshold !== undefined)
        overrides.threshold = Number(threshold);
    const config = await (0, config_1.loadConfig)(optionalInput('config'), overrides);
    const client = new github_1.GitHubClient({ owner: ctx.owner, repo: ctx.repo, token });
    const since = new Date(Date.now() - config.dedup.windowDays * DAY_MS);
    const recent = await client.listRecentIssues(since);
    const result = await (0, analyzer_1.triageIssue)(issue, recent, config, (0, providers_1.createProvider)(config));
    const applyLabels = boolInput('apply-labels', config.comment.applyLabels);
    const postComment = boolInput('post-comment', config.comment.enabled);
    if (applyLabels) {
        await client.addLabels(issue.number, result.labels);
        core.info(`已添加标签：${result.labels.join(', ')}`);
    }
    else {
        core.info('apply-labels=false，跳过标签写入');
    }
    let upsert = null;
    if (postComment) {
        upsert = await client.upsertSingleComment(issue.number, config.comment.marker, result.summaryComment);
        core.info(`汇总评论：${upsert.action}（id=${upsert.commentId}，清理历史重复 ${upsert.removedDuplicates} 条）`);
    }
    else {
        core.info('post-comment=false，跳过评论写入');
    }
    core.setOutput('type', result.classification.type);
    core.setOutput('priority', result.priority.level);
    core.setOutput('labels', result.labels.join(','));
    core.setOutput('needs-follow-up', String(result.quality.needsFollowUp));
    core.setOutput('duplicates', JSON.stringify(result.duplicates.map((duplicate) => duplicate.number)));
    core.setOutput('comment-action', upsert?.action ?? 'disabled');
    core.setOutput('comment-id', String(upsert?.commentId ?? ''));
    core.setOutput('result-json', JSON.stringify(result));
    for (const warning of result.warnings)
        core.warning(warning);
    core.info(`#${issue.number} 分流完成：${result.classification.type} / ${result.priority.level} / ` +
        `疑似重复 ${result.duplicates.length} 条 / 需要追问 ${result.quality.needsFollowUp ? '是' : '否'}`);
}
run().catch((error) => {
    core.setFailed(error instanceof Error ? error.message : String(error));
});
//# sourceMappingURL=action.js.map