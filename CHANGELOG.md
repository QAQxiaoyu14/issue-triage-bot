# Changelog

本项目遵循语义化版本，所有值得注意的变更都会记录在这里。

## [0.1.0] - 2026-12-09

首个可用版本。

### Added

- **分类**：按标题与正文判定 `bug / feature / docs / question / chore`，输出置信度与可读的判定理由。
- **优先级**：P0–P3 规则引擎，命中数据丢失、安全漏洞、崩溃/回归等硬信号；理由逐条列出命中的关键词与规则。
- **标签**：类型、优先级、缺少复现步骤 / 日志 / 环境信息、疑似重复，支持在配置文件中自定义映射。
- **追问**：检测描述过短、缺复现步骤、缺环境信息、缺日志，生成礼貌的中文清单式追问；默认只对 bug 类要求这三项，可通过 `quality.requireReproFor` 调整。
- **查重**：与最近 30 天 Issue 做标题相似度比对（token Jaccard + 字符二元组 Dice + LCS 加权），输出疑似重复及链接；窗口与阈值可配置。
- **模型后端**：OpenAI、DeepSeek、Grok、Ollama（统一 OpenAI 兼容 `/chat/completions`），以及完全离线、不需要 API Key 的纯规则模式；模型缺 Key、超时、返回非法 JSON 时自动回退规则模式并记录告警。
- **两种用法**：CLI（`analyze` / `validate-config` / `providers`，支持本地 JSON、远端仓库、JSON/Markdown 输出、`--apply` 写回）与 GitHub Action（`action.yml`，Node 20）。
- **不刷屏**：Action 通过 HTML 标记维护唯一一条汇总评论，重复运行原地更新、内容未变化则跳过、历史重复评论自动清理。
- **工程化**：TypeScript 严格模式、128 项单元测试、GitHub Actions CI（Node 20/22）、Dockerfile、MIT 协议、示例数据与冒烟脚本。

### Notes

- GitHub 没有「置顶评论」API，因此「一条置顶评论」实现为**唯一一条机器人汇总评论**（含追问内容），靠标记幂等更新而非置顶。
- 优先级、标签、查重、追问均为确定性规则，便于审计和自定义；模型用于语义分类与优先级建议，硬信号规则始终优先。
