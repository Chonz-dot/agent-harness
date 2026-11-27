# agent-harness

My working harness for AI coding agents (Claude Code, Codex, Pi): the rules they follow, the skills they load, and the guards that stop them from doing damage. It is the setup I use every day. Most files are in Chinese, the language I work in.

The core idea: **the model is not the bottleneck — the harness is.** Reliability comes from rules with a real failure behind them, checks enforced by code rather than reminders, and a clear line between what the agent may propose and what a human or deterministic code must decide.

---

## 设计原则

1. **每条规则必须有来历**：没有真实翻车打底的规则不写；凭空预建配置是过度工程。规则被违反却无人在意，就删掉它。
2. **能用代码强制的不写成"请记得"**：Hook、测试、确定性校验优先于自然语言提醒。
3. **投入与"重复频率 × 出错代价"成正比**：按项目的出错代价分级配置，而不是逐个项目定制。

| 项目类型 | 判断标准 | 必须配置 |
|---|---|---|
| 交易/资金类 | 能触发下单、转账、改仓位 | 提案-裁决分离；测试强制；提案连理由落盘；停机规则 |
| 长期运行监控类 | 无人值守持续运行 | 心跳自检 + 静默失败告警 |
| 研究/信息类 | 输出影响人的决策 | 来源引用；置信度标注；关键数字可回溯 |
| 一次性工具 | 用完即弃 | 零配置，全局规则兜底 |

**提案-裁决模式**（交易 agent）：同样输入希望每次输出都一样的节点，不交给 agent。Agent 负责信号解读、叙事综合、入场论点、复盘归因，输出结构化提案；仓位公式、风控上限、下单校验、止损执行由确定性代码裁决。完整说明见 [`shared/skills/harness-guide`](shared/skills/harness-guide/SKILL.md)。

**分工**：人决定目标、取舍、不可逆操作和风险边界；模型做需要理解和判断的工作；脚本做输入相同就该输出相同的步骤；测试和独立审查为 agent 的输出建立反馈层。

## 目录

```text
claude/         Claude Code：CLAUDE.md、settings、rules、agents、commands、hooks
codex/          Codex：AGENTS.md 和自定义 agents
pi/             Pi：AGENTS.md、settings 模板、presets、prompts、extensions
herdr/          Herdr（持久终端会话管理）的最小配置
firstmate/      Firstmate（多 agent 调度）的启动配置
shared/skills/  三个 harness 共用的 Skills
bin/install     带备份的符号链接安装器
bin/doctor      配置、链接和敏感文件检查
```

## 值得一看的部分

### 守卫：危险操作必须人工确认

- [`claude/hooks/guard-remote-writes.sh`](claude/hooks/guard-remote-writes.sh)：Claude Code 执行 Bash 前的拦截 Hook。强推、硬重置、递归删除、替换 crontab 一律要求确认；命令触及远程主机或容器时，再检查容器重启、上传文件、数据库迁移、SQL/ORM 写入、`--write` 开关和系统服务变更。只读诊断不拦，避免告警疲劳导致闭眼点确认。弹窗按"做什么 / 打到哪 / 可能造成什么"三段展示。
- [`pi/extensions/security/`](pi/extensions/security/)：Pi 的确定性工具门禁（带测试）。阻止内置文件工具访问常见凭证路径和直接写 `.git/` 内部；工作区外写入、递归删除、权限变更、远端写入、发布和基础设施变更要求确认；非交互模式下需要确认的操作直接拒绝（fail closed）。它是误操作门禁，不是沙箱。

### 工作规则

- [`claude/CLAUDE.md`](claude/CLAUDE.md)：先讨论后编码、命名黑名单（禁用 enhance / improve / update / new 这类模糊词）、项目结构红线、Git 规范、回复格式。
- [`claude/rules/common/`](claude/rules/common/)：编码风格、测试要求（涉及资金的逻辑必须先写测试）、安全红线。

### Skills

| Skill | 调用方式 | 用途 |
|---|---|---|
| `harness-guide` | 任务匹配 | 项目分级、触发器清单、提案-裁决模式、跨会话交接模板 |
| `source-command-plan` | 人工显式 | 逐问澄清、方案比较、vertical-slice 计划和确认门 |
| `source-command-tdd` | 任务匹配 | Seam-first、behavior-first TDD |
| `diagnosing-bugs` | 任务匹配 | Tight feedback loop、可证伪假设和回归验证 |
| `codebase-design` | 任务匹配 | Deep module、seam、adapter、leverage 和 locality |
| `domain-modeling` | 任务匹配 | 领域词汇、边界场景、稀缺 ADR |
| `writing-great-skills` | 人工显式 | Skill 的可预测性、上下文成本和渐进披露 |
| `plain-language-briefing` | 任务匹配 | 把复杂状态、架构、方案和风险转换成白话简报 |
| `source-command-python-review` | 任务匹配 | Python 专项审查 |

### Pi 模型 Preset

[`pi/presets.json`](pi/presets.json) 定义人工、可解释的任务路由（`general` / `fast` / `deep` / `research` / `finance`），不按 quota 或 prompt 内容自动切换。

## 安装

这是我个人在两台 Mac 之间同步的配置，**运行安装器前请先读一遍 `bin/install`**：它会把 `~/.claude`、`~/.codex`、`~/.pi/agent`、`~/.agents/skills` 下的文件替换成指向本仓库的符号链接，被替换的文件移到带时间戳的备份目录。

前置条件：`git gh jq node rg pi herdr tmux`，以及 `~/.local/share/firstmate` 下的 [Firstmate](https://github.com/kunchenguid/firstmate) checkout（安装器会检查）。

```bash
bin/install --dry-run   # 预览
bin/install --apply     # 应用
bin/doctor --links      # 检查
```

守卫 Hook 不在安装器里，需要手动链接：

```bash
mkdir -p ~/.claude/hooks
ln -s "$PWD/claude/hooks/guard-remote-writes.sh" ~/.claude/hooks/guard-remote-writes.sh
```

`claude/settings.json` 默认使用普通权限模式（每次敏感操作都询问）。我自己日常用的是自动模式（`"defaultMode": "auto"`）：危险操作交给上面的守卫 Hook 和自动模式的分类器兜底，换来更少的打断。这是个人取舍，要不要切换请自己判断。`autoMode.environment` 是自动模式用的环境描述，这里是占位示例，按自己的环境填写。settings 中另一个 Hook（`herdr-agent-state.sh`）由 `herdr integration install claude` 生成。

只想要其中一部分也可以：把单个 Skill 目录复制到 `~/.claude/skills/` 或 `~/.agents/skills/` 即可使用。

## 不进 Git 的内容

认证文件、会话与历史、缓存和日志、Project Trust、机器专属路径、SSH 配置、API key、OAuth token、`.env`。

## 致谢与许可

部分 Skills、审查 agent 和 Pi Preset 扩展改编自 [mattpocock/skills](https://github.com/mattpocock/skills)、[affaan-m/ECC](https://github.com/affaan-m/ECC) 和 [earendil-works/pi](https://github.com/earendil-works/pi)，均为 MIT 许可，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

本仓库以 [MIT](LICENSE) 许可发布。
