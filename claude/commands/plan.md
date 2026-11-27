---
description: 逐问澄清重大需求，比较方案，并在确认前保持只读
argument-hint: "[需求或决策]"
---

加载并完整遵循 `source-command-plan` Skill，使用 `$ARGUMENTS` 作为初始需求。

本命令进入讨论与计划模式：一次只问一个最高杠杆问题，事实自行调查，取舍由用户决定；输出可验证的 vertical-slice 计划，并等待明确的“确认实施”。确认前不得修改代码、配置、Git 状态或外部系统。
