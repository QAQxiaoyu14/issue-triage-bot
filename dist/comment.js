"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.renderFollowUpComment = renderFollowUpComment;
exports.renderSummaryComment = renderSummaryComment;
const version_1 = require("./version");
/** Polite, actionable checklist for issues that are missing context. */
function renderFollowUpComment(quality) {
    const items = [];
    if (quality.tooVague) {
        items.push('- [ ] **更详细的描述**：目前正文比较简短，麻烦补充预期行为、实际行为和出现场景');
    }
    if (quality.missingReproduction) {
        items.push('- [ ] **复现步骤**：从干净状态开始，用 1. / 2. / 3. 列出能稳定触发问题的操作');
    }
    if (quality.missingEnvironment) {
        items.push('- [ ] **运行环境**：操作系统、运行时或浏览器版本、以及本项目版本');
    }
    if (quality.missingLogs) {
        items.push('- [ ] **日志或错误堆栈**：贴出完整报错（建议用代码块包裹，注意先去掉敏感信息）');
    }
    if (items.length === 0)
        return '';
    return [
        '感谢提交这个 Issue！为了让维护者更快定位问题，方便补充下面几项信息吗 🙏',
        '',
        ...items,
        '',
        '直接回复本 Issue 就可以，信息补齐后我们会重新评估优先级。谢谢！',
    ].join('\n');
}
/**
 * The single sticky comment posted by the GitHub Action. It starts with the
 * configured HTML marker so the action can find and PATCH it later instead of
 * posting a new comment on every run.
 */
function renderSummaryComment(core, config) {
    const source = core.classification.source === 'llm'
        ? `模型模式（${core.provider}）`
        : '纯规则模式';
    const labelList = core.labels.map((label) => `\`${label}\``).join(' · ') || '（无）';
    const lines = [
        config.comment.marker,
        '',
        '## 🧭 Issue Triage 结果',
        '',
        '| 项目 | 判定 |',
        '| --- | --- |',
        `| 类型 | \`${config.labels.type[core.classification.type]}\` · **${core.classification.type}**（置信度 ${core.classification.confidence.toFixed(2)}，${source}） |`,
        `| 优先级 | \`${config.labels.priority[core.priority.level]}\` · **${core.priority.level}** |`,
        `| 建议标签 | ${labelList} |`,
        '',
        `**分类理由**：${core.classification.reason}`,
        '',
        `**优先级理由**：${core.priority.reason}`,
        '',
        `**信息完整性**：${core.quality.needsFollowUp ? core.quality.notes.join('；') : '未发现明显缺失，无需追问'}`,
        '',
    ];
    if (core.quality.needsFollowUp && core.followUpComment) {
        lines.push('### 📝 需要补充信息', '', core.followUpComment, '');
    }
    if (core.duplicates.length > 0) {
        lines.push(`### 🔎 疑似重复（最近 ${config.dedup.windowDays} 天，相似度阈值 ${config.dedup.threshold}）`, '');
        for (const duplicate of core.duplicates) {
            lines.push(`- [#${duplicate.number} ${duplicate.title}](${duplicate.html_url}) · 相似度 ${duplicate.score.toFixed(2)} · ${duplicate.created_at.slice(0, 10)}`);
        }
        lines.push('');
    }
    else {
        lines.push(`**疑似重复**：最近 ${config.dedup.windowDays} 天内未发现相似度达到 ${config.dedup.threshold} 的 Issue。`, '');
    }
    if (core.warnings.length > 0) {
        lines.push(`> ⚠️ ${core.warnings.join('；')}`, '');
    }
    lines.push('---', '', `<sub>issue-triage-bot v${version_1.VERSION} · ${source} · 同一 Issue 只保留这一条汇总评论，内容更新时原地修改，不会重复刷屏。</sub>`);
    return lines.join('\n');
}
//# sourceMappingURL=comment.js.map