# issue-triage-bot

> 给开源维护者自动分流 GitHub Issue 的工具：收到新 Issue 就自动读内容、打标签、评优先级、找重复，省得维护者一条一条看。

- 版本 **v0.1.0** · 协议 **MIT** · TypeScript 严格模式 · Node.js **>= 20**
- 两种用法：**GitHub Action**（自动跑）和 **CLI**（本地 / 脚本 / CI 里跑）
- 五种后端：**纯规则模式（不需要任何 API Key）**、OpenAI、DeepSeek、Grok、Ollama

---

## 1. 它解决什么问题

维护者打开 Issue 列表时，往往要重复同一串动作：判断这是 bug 还是提问、估计严重程度、挑标签、发现信息不全再回去问一句、隐约记得几周前有人报过同样的问题却翻不到。单次只要两分钟，一天几十条就会把整块时间切碎；而新贡献者常常因为等不到第一句回应就走了。

这个工具把这条流水线自动化：

1. 读标题和正文，分类 `bug / feature / docs / question / chore`，并写清判定依据；
2. 评 `P0–P3` 优先级，逐条列出命中的关键词与规则；
3. 生成标签（类型、优先级、缺复现 / 缺日志 / 缺环境、疑似重复）；
4. 检测「描述太空 / 缺复现步骤 / 缺环境信息 / 缺日志」，生成一条礼貌的中文追问；
5. 与最近 30 天的 Issue 比标题相似度，疑似重复的贴上链接；
6. 在 Action 里把这些合并成**唯一一条**机器人评论，重复运行原地更新，不刷屏。

除「语义分类」外，优先级、标签、查重、追问都是确定性规则，结果可审计、可自定义；模型不可用时自动回退到规则模式，功能不残缺。

## 2. 功能一览

| 功能 | 说明 | 需要 API Key |
| --- | --- | --- |
| 类型分类 | 关键词打分（标题权重 3 / 正文权重 1）+ 标题前缀强信号，输出置信度与得分分布 | 否 |
| 优先级 P0–P3 | 硬信号（数据丢失、安全漏洞、崩溃、回归、自定义规则）+ 类型基线 | 否 |
| 打标签 | 类型 / 优先级 / 三项缺失 / 疑似重复，映射可在配置里改 | 否 |
| 自动追问 | 只列出真正缺失的项，默认仅对 `bug` 要求复现步骤、环境、日志 | 否 |
| 简单去重 | 30 天窗口内标题相似度（token Jaccard + 字符二元组 Dice + LCS 加权） | 否 |
| 模型语义分类 | OpenAI / DeepSeek / Grok / Ollama，统一走 OpenAI 兼容 `/chat/completions` | 除 Ollama 外需要 |
| 离线运行 | `provider: rules`，无网络、无 Key，全部功能可用 | 否 |
| 幂等评论 | 靠 HTML 标记维护唯一一条汇总评论，支持 created / updated / skipped | 否 |

## 3. 安装

项目交付时已包含构建产物 `dist/`，解压后即可用。

```bash
# 方式 A：直接用 CLI（最省事）
npm ci
npm run build
node dist/cli.js --help

# 方式 B：全局安装成命令
npm install -g .
issue-triage-bot --version

# 方式 C：Docker
docker build -t issue-triage-bot .
docker run --rm -v "$PWD/examples:/data" issue-triage-bot \
  analyze --input /data/issue-bug.json --recent /data/recent-issues.json --config /data/config.yml
```

GitHub Action 的用法见第 5 节，不需要 `npm install`：`dist/action/index.js` 是自包含打包文件。

## 4. CLI 用法

已在 `examples/` 里放好可直接运行的样例输入（`issue-bug.json`、`issue-feature.json`、`recent-issues.json`、`config.yml`）。它们是**用于演示和测试的真实输入样例**，不是伪造的输出结果；`examples/output.md` 则由 `npm run smoke` 真实运行生成。

```bash
# 离线分析一个 Issue，输出 Markdown 汇总评论（默认格式）
node dist/cli.js analyze \
  --input examples/issue-bug.json \
  --recent examples/recent-issues.json \
  --config examples/config.yml

# 结构化输出，便于接脚本
node dist/cli.js analyze \
  --input examples/issue-bug.json \
  --recent examples/recent-issues.json \
  --config examples/config.yml \
  --format json

# 校验配置、查看内置后端、查看版本
node dist/cli.js validate-config --config examples/config.yml
node dist/cli.js providers
node dist/cli.js --version
```

输入来源三选一：

- `--input <file>`：单个 Issue JSON，或 `{ "issue": {...}, "recentIssues": [...] }` 打包文件；
- `--recent <file>`：最近 Issue 列表（数组或 `{ "issues": [...] }`），用于查重；
- `--repo <owner/repo> --issue <number>`：直接从 GitHub 读取，并自动拉取最近 N 天的 Issue。示例里的 `acme/report-kit` 是演示仓库名，换成你自己的即可。

写回 GitHub（打标签 + 维护唯一汇总评论）需要 `issues: write` 权限，Token 通过环境变量提供，不要写在命令行里：

```bash
export GITHUB_TOKEN="$(gh auth token)"
node dist/cli.js analyze --repo acme/report-kit --issue 142 --apply
```

其它常用参数：`--provider`、`--model`、`--base-url`、`--api-key-env`、`--window-days`、`--threshold`、`--out <file>`。`--apply` 缺省时是纯 dry-run，只输出不写入。

## 5. GitHub Action 用法

`action.yml` 声明 `using: node20`，入口是随仓库提交的 `dist/action/index.js`（ncc 自包含打包，运行时不依赖 `node_modules`）。

集成步骤（不依赖任何外部仓库地址）：

1. 把本项目的 `action.yml` 和 `dist/action/` 复制到你仓库的 `.github/actions/issue-triage-bot/`；
2. 把 `examples/triage-workflow.yml` 复制到 `.github/workflows/issue-triage.yml`；
3. 按需在 `.github/issue-triage-bot.yml` 写配置（可直接改 `config.default.yml`）。

`examples/triage-workflow.yml` 的内容：

```yaml
name: Issue triage

on:
  issues:
    types: [opened, edited, reopened]

permissions:
  contents: read
  issues: write

jobs:
  triage:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: 自动分流 Issue
        uses: ./.github/actions/issue-triage-bot
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          config: .github/issue-triage-bot.yml
          provider: rules
          apply-labels: 'true'
          post-comment: 'true'
```

也可以把本项目作为独立 Action 仓库发布，届时把 workflow 里的 `uses:` 改成你推送该仓库后得到的地址，并用 `v0.1.0` 标签固定版本。

**输入**：`github-token`（必填）、`config`、`provider`、`model`、`base-url`、`api-key-env`、`window-days`、`threshold`、`apply-labels`、`post-comment`。
**输出**：`type`、`priority`、`labels`、`duplicates`、`needs-follow-up`、`comment-action`、`comment-id`、`result-json`。

### 「一次只发一条置顶评论」怎么落地

GitHub 没有「置顶评论」API，所以这里实现为**唯一一条机器人汇总评论**：评论以隐藏的 HTML 标记开头，Action 每次先列出已有评论，找到带标记的旧评论就 `PATCH` 更新，内容完全没变则直接跳过，历史遗留的重复机器人评论会被删除。因此 `opened / edited / reopened` 反复触发也只会有一条评论，追问内容也内嵌在这同一条里，不会另外再发一条。

`comment-action` 输出值为 `created / updated / skipped / disabled`，可直接观察这个机制是否生效。

## 6. 配置

配置文件是 YAML，采用**深合并**：只写要改的字段，其余沿用内置默认值；写错字段名会直接报错，不会静默忽略。完整默认值见 `config.default.yml`，下面是带自定义标签映射与优先级规则的真实示例（即 `examples/config.yml` 的核心部分）：

```yaml
version: 1
provider: rules

labels:
  type:
    bug: "kind/bug"
    feature: "kind/feature"
  priority:
    P0: "prio/P0"
    P1: "prio/P1"
  extra:
    needsReproduction: "needs/repro"
    needsLogs: "needs/logs"
    needsEnvironment: "needs/env"
    duplicate: "maybe-duplicate"

classification:
  keywords:
    bug:
      - "导出失败"
      - "export failure"

# 自定义优先级规则视为硬信号，永远优先于模型建议
priority:
  base:
    bug: P2
    feature: P3
  rules:
    - level: P0
      keywords: ["导出数据损坏", "export corruption"]
      reason: "导出结果损坏会造成用户数据丢失，必须立即处理"

quality:
  minBodyLength: 80
  requireReproFor: [bug]
  followUpEnabled: true

dedup:
  enabled: true
  windowDays: 30
  threshold: 0.65
  maxResults: 3
```

| 配置段 | 关键字段 | 作用 |
| --- | --- | --- |
| `provider` | `rules / openai / deepseek / grok / ollama` | 选择分析后端 |
| `llm` | `model / baseUrl / apiKeyEnv / timeoutMs / temperature` | 覆盖模型后端参数 |
| `labels.type` / `labels.priority` / `labels.extra` | 各类型字符串 | 自定义标签映射 |
| `classification.keywords` | 各类型字符串数组 | **追加**项目专有关键词，不覆盖内置词表 |
| `classification.defaultType` | 默认 `question` | 完全没命中关键词时的兜底类型 |
| `priority.base` | 各类型的 P0–P3 | 未命中规则时的基线优先级 |
| `priority.rules` | `{ level, keywords, reason }` 数组 | 自定义优先级规则，命中即生效且视为硬信号 |
| `quality` | `minBodyLength / requireReproFor / followUpEnabled` | 追问触发条件 |
| `dedup` | `enabled / windowDays / threshold / maxResults` | 查重窗口与阈值（0–1） |
| `comment` | `enabled / applyLabels / marker` | 是否写评论 / 标签，以及幂等标记 |

## 7. 模型后端

四家后端都走 OpenAI 兼容的 `POST /chat/completions`，用 Node 内置 `fetch` 实现，没有引入各家 SDK。模型只负责语义分类与优先级建议；优先级规则里的硬信号始终优先，保证自定义规则可审计。

| provider | 默认 endpoint | 默认模型 | API Key 环境变量 |
| --- | --- | --- | --- |
| `rules` | 离线规则引擎 | — | 不需要 |
| `openai` | `https://api.openai.com/v1` | `gpt-4o-mini` | `OPENAI_API_KEY` |
| `deepseek` | `https://api.deepseek.com/v1` | `deepseek-chat` | `DEEPSEEK_API_KEY` |
| `grok` | `https://api.x.ai/v1` | `grok-3-mini` | `XAI_API_KEY` |
| `ollama` | `http://localhost:11434/v1` | `llama3.1` | 不需要 |

```bash
# 先在环境变量中设置 DEEPSEEK_API_KEY（值由你的账号提供）
node dist/cli.js analyze \
  --input examples/issue-bug.json --provider deepseek --model deepseek-chat --format json

# 本地 Ollama：不需要任何 Key
node dist/cli.js analyze --input examples/issue-bug.json --provider ollama --model qwen2.5
```

模型缺 Key、超时、返回非约定 JSON 或 HTTP 错误时，会自动回退到纯规则模式，并在结果的 `warnings` 与汇总评论里写明原因，不会静默给出空结果。

## 8. 输出示例

下面这段是 `npm run smoke` 用 `examples/issue-bug.json` + `examples/recent-issues.json` + `examples/config.yml` **真实运行生成**的，原文件见 `examples/output.md`：

```markdown
<!-- issue-triage-bot:v0.1.0 -->

## 🧭 Issue Triage 结果

| 项目 | 判定 |
| --- | --- |
| 类型 | `kind/bug` · **bug**（置信度 0.95，纯规则模式） |
| 优先级 | `prio/P1` · **P1** |
| 建议标签 | `kind/bug` · `prio/P1` · `needs/repro` · `needs/logs` · `needs/env` · `maybe-duplicate` |

**分类理由**：命中关键词 「crashes」（标题命中权重 3，正文命中权重 1）；各类型得分 bug=3 / feature=0 / docs=0 / question=0 / chore=0，取最高分判定为 bug。

**优先级理由**：内置硬信号「crashes」→ P1：核心功能崩溃、回归或阻断性问题，影响正常使用。取最高严重度 P1（bug 类型基线为 P2）。

**信息完整性**：正文仅 28 个字符 / 5 个词（字符阈值 80），描述过于简短；未检测到复现步骤；未检测到运行环境或版本信息；未检测到日志或错误堆栈

### 📝 需要补充信息

感谢提交这个 Issue！为了让维护者更快定位问题，方便补充下面几项信息吗 🙏

- [ ] **更详细的描述**：目前正文比较简短，麻烦补充预期行为、实际行为和出现场景
- [ ] **复现步骤**：从干净状态开始，用 1. / 2. / 3. 列出能稳定触发问题的操作
- [ ] **运行环境**：操作系统、运行时或浏览器版本、以及本项目版本
- [ ] **日志或错误堆栈**：贴出完整报错（建议用代码块包裹，注意先去掉敏感信息）

直接回复本 Issue 就可以，信息补齐后我们会重新评估优先级。谢谢！

### 🔎 疑似重复（最近 30 天，相似度阈值 0.65）

- [#118 App crashes when exporting a report with 1000+ rows](https://github.com/acme/report-kit/issues/118) · 相似度 0.91 · 2026-11-28

---

<sub>issue-triage-bot v0.1.0 · 纯规则模式 · 同一 Issue 只保留这一条汇总评论，内容更新时原地修改，不会重复刷屏。</sub>
```

`--format json` 返回完整的 `TriageResult`。下面是同一次运行的真实输出前 52 行（末尾的 `followUpComment`、`warnings`、`summaryComment` 三个字段为节省篇幅省略，逐字内容可用上面的命令复现）：

```json
{
  "issue": {
    "number": 142,
    "title": "App crashes when exporting a report with more than 1000 rows",
    "html_url": "https://github.com/acme/report-kit/issues/142"
  },
  "analyzedAt": "2026-12-09T02:31:21.031Z",
  "provider": "rules",
  "classification": {
    "type": "bug",
    "confidence": 0.95,
    "reason": "命中关键词 「crashes」（标题命中权重 3，正文命中权重 1）；各类型得分 bug=3 / feature=0 / docs=0 / question=0 / chore=0，取最高分判定为 bug。",
    "source": "rules"
  },
  "priority": {
    "level": "P1",
    "reason": "内置硬信号「crashes」→ P1：核心功能崩溃、回归或阻断性问题，影响正常使用。取最高严重度 P1（bug 类型基线为 P2）。",
    "matchedRules": [
      "内置硬信号「crashes」→ P1：核心功能崩溃、回归或阻断性问题，影响正常使用"
    ],
    "hardSignal": true
  },
  "labels": [
    "kind/bug",
    "prio/P1",
    "needs/repro",
    "needs/logs",
    "needs/env",
    "maybe-duplicate"
  ],
  "quality": {
    "tooVague": true,
    "missingReproduction": true,
    "missingEnvironment": true,
    "missingLogs": true,
    "needsFollowUp": true,
    "notes": [
      "正文仅 28 个字符 / 5 个词（字符阈值 80），描述过于简短",
      "未检测到复现步骤",
      "未检测到运行环境或版本信息",
      "未检测到日志或错误堆栈"
    ]
  },
  "duplicates": [
    {
      "number": 118,
      "title": "App crashes when exporting a report with 1000+ rows",
      "html_url": "https://github.com/acme/report-kit/issues/118",
      "created_at": "2026-11-28T14:03:11Z",
      "score": 0.9076
    }
  ],
```

`analyzedAt` 是运行时刻，其余字段由规则引擎确定性产出。`examples/output.md` 是同一结果的可读 Markdown 版本，由 `npm run smoke` 自动生成，不是手写示例。

**关于查重**：样例里 `recent-issues.json` 还包含 #95（`Crash on large CSV export`，相似度不足）和 #61（标题与当前 Issue 完全相同，但创建于 2026-06-01，超出 30 天窗口）。真实运行中这两条都没有出现在结果里，分别验证了阈值过滤与时间窗口过滤。

## 9. 已知边界

- 规则模式是关键词启发式，不是语义理解；项目黑话建议通过 `classification.keywords` 补充。
- 查重只比较**标题**，不做正文语义相似度，也不跨仓库；阈值 0.65 可按仓库习惯调整。
- 追问默认只对 `bug` 类型要求复现步骤 / 环境 / 日志，因为让 feature 请求贴堆栈是噪音；可通过 `quality.requireReproFor` 改。
- GitHub 没有评论置顶 API，「一条置顶评论」实现为唯一一条机器人汇总评论（见第 5 节）。
- `--apply` 与 Action 写操作需要 `issues: write` 权限；只读分析（dry-run）不需要 Token。

## 10. 开发与自检

```bash
npm ci                 # 安装依赖
npm run typecheck      # 源码 + 测试代码类型检查
npm test               # 128 项单元测试
npm run build          # tsc 编译 + ncc 打包 Action
npm run smoke          # CLI 样例冒烟（14 项，含回退与错误处理）
npm run smoke:action   # Action 冒烟（本地 mock GitHub API，6 项）
npm run verify         # 以上全流程
```

`npm run smoke:action` 会启动一个本地 HTTP mock，模拟 GitHub REST API，真实执行打包后的 `dist/action/index.js`，验证「首次创建 → 重复跳过 → 内容变化原地更新 → 清理历史重复评论 → 跳过非 issues 事件 → 跳过 PR」这条链路，不需要网络或 Token。

`.github/workflows/ci.yml` 在 Node 20 / 22 两个版本上跑完整流程，并对生产依赖做安全审计。

目录结构：

```
src/          核心库（配置、规则引擎、providers、GitHub 客户端、CLI、Action 入口）
test/         单元测试
scripts/      构建辅助与冒烟脚本
examples/     样例输入、自定义配置、示例 workflow、真实输出
dist/         构建产物（dist/action/index.js 为自包含 Action）
action.yml    GitHub Action 元数据
Dockerfile    多阶段构建
```

## 11. 许可证

MIT，见 [LICENSE](LICENSE)。
