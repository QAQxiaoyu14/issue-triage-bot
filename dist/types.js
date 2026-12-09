"use strict";
/**
 * Shared domain types for issue-triage-bot.
 *
 * The whole pipeline is built around one input shape (Issue) and one output
 * shape (TriageResult). Keeping them in a single module makes the CLI, the
 * GitHub Action and the library entry point interchangeable.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROVIDER_NAMES = exports.PRIORITY_LEVELS = exports.ISSUE_TYPES = void 0;
exports.ISSUE_TYPES = ['bug', 'feature', 'docs', 'question', 'chore'];
exports.PRIORITY_LEVELS = ['P0', 'P1', 'P2', 'P3'];
exports.PROVIDER_NAMES = ['rules', 'openai', 'deepseek', 'grok', 'ollama'];
//# sourceMappingURL=types.js.map