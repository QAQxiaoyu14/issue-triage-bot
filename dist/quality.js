"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasReproduction = hasReproduction;
exports.hasEnvironment = hasEnvironment;
exports.hasLogs = hasLogs;
exports.assessQuality = assessQuality;
const text_1 = require("./text");
const REPRO_PATTERN = /(steps?\s*to\s*reproduce|repro(?:duction)?\s*steps?|how to reproduce|复现步骤|重现步骤|如何复现|复现方式|复现流程|最小复现|重现方式)/i;
const ENV_PATTERN = /\b(os|operating system|windows|macos|mac os|linux|ubuntu|debian|centos|android|ios|browser|chrome|firefox|safari|edge|node(?:js)?\s*v?\d|python\s*\d|java\s*\d|runtime|version)\b|系统|版本|环境|平台|运行时/i;
const LOG_PATTERN = /(?:error|exception|traceback|stack trace|panic:|fatal:|segfault|at\s+[\w.$]+\(|错误堆栈|报错信息|日志|堆栈|控制台输出)/i;
const VERSION_PATTERN = /\bv?\d+\.\d+(?:\.\d+)?\b/;
/** Does the text describe a reproducible sequence? */
function hasReproduction(text) {
    if (REPRO_PATTERN.test(text))
        return true;
    const numberedSteps = text.match(/(?:^|\n)\s*\d[.)、]\s*\S/g) ?? [];
    if (numberedSteps.length >= 2)
        return true;
    return /(?:^|\n)\s*(?:step\s*1|步骤\s*1|第一步)\b/i.test(text);
}
/** Does the text mention OS / runtime / library versions? */
function hasEnvironment(text) {
    return ENV_PATTERN.test(text) || VERSION_PATTERN.test(text);
}
/** Does the text include a log block or an error signature? */
function hasLogs(text) {
    if (/```[\s\S]{8,}?```/.test(text))
        return true;
    return LOG_PATTERN.test(text);
}
/**
 * Check whether an issue is actionable. Reproduction / environment / logs are
 * only required for the types listed in `quality.requireReproFor` (bug by
 * default) — asking a feature request for a stack trace would be noise.
 */
function assessQuality(title, body, type, config) {
    const trimmed = body.trim();
    const text = `${title}\n${body}`;
    const requiresDetails = config.quality.requireReproFor.includes(type);
    const tooVague = trimmed.length < config.quality.minBodyLength || (0, text_1.wordCount)(trimmed) < 12;
    const missingReproduction = requiresDetails && !hasReproduction(text);
    const missingEnvironment = requiresDetails && !hasEnvironment(text);
    const missingLogs = requiresDetails && !hasLogs(text);
    const notes = [];
    if (tooVague) {
        notes.push(`正文仅 ${trimmed.length} 个字符 / ${(0, text_1.wordCount)(trimmed)} 个词（字符阈值 ${config.quality.minBodyLength}），描述过于简短`);
    }
    if (missingReproduction)
        notes.push('未检测到复现步骤');
    if (missingEnvironment)
        notes.push('未检测到运行环境或版本信息');
    if (missingLogs)
        notes.push('未检测到日志或错误堆栈');
    return {
        tooVague,
        missingReproduction,
        missingEnvironment,
        missingLogs,
        needsFollowUp: tooVague || missingReproduction || missingEnvironment || missingLogs,
        notes,
    };
}
//# sourceMappingURL=quality.js.map