---
name: diagnosing-bugs
description: 以 tight feedback loop 诊断困难 Bug、偶发错误和性能回归。用户要求 diagnose、debug，或报告 broken、failing、slow、flaky 时使用。
---

# 诊断困难问题

先建立能捕获用户**具体症状**的反馈闭环，再解释原因。除非明确说明理由，不跳过阶段。

## 1. 建立 tight feedback loop

优先构造一个可重复执行的验证命令：

1. 失败测试：unit、integration 或 E2E，选择能覆盖真实故障的最高 seam。
2. HTTP/CLI 脚本：固定输入并断言输出、状态码或耗时。
3. Browser automation：断言 DOM、console 或 network 中的具体症状。
4. Trace replay、最小 harness、property/fuzz、differential test 或 `git bisect run`。
5. 必须由人操作时，写清步骤、预期信号和需要回传的 artifact。

闭环必须：

- **Red-capable**：能捕获本次故障，而不只是“没有崩溃”。
- **Deterministic**：同样输入得到稳定结论；flaky 问题先提高复现率。
- **Fast**：尽量缩短到秒级。
- **Agent-runnable**：优先无需人工参与。

如果无法建立闭环，停止猜测，列出已尝试方法，并请求可复现环境、HAR/log/core dump、带时间戳的录屏，或请求添加临时生产 instrumentation 的许可。

## 2. 复现并最小化

运行闭环并确认出现的是用户报告的同一问题。逐个删减输入、配置、数据、调用方和步骤；每删一项就重跑。最小复现中每个剩余元素都应是故障发生的必要条件。

## 3. 生成可证伪假设

列出 3–5 个排序后的假设，避免锚定第一个看似合理的解释。每个假设都写成预测：

> 如果 X 是原因，那么改变 Y 后，症状会消失、增强或出现可观测差异 Z。

向用户展示排序和证据；用户离线时可继续验证，但不能把未验证假设写成事实。

## 4. 定向验证

一次只改变一个变量。每个 probe 必须对应一个假设：

1. 优先 debugger、REPL、profiler 或 query plan。
2. 其次在能区分假设的 seam 添加最少日志。
3. 临时日志使用唯一前缀，例如 `[DEBUG-a4f2]`。
4. 不记录凭证、个人信息、完整请求体或其他敏感数据。
5. 生产 instrumentation、外部系统写入和权限变更必须先获得确认。

性能问题先记录 baseline，再 profile 或 bisect；不要用“多打日志”代替测量。

## 5. 修复与回归

存在正确测试 seam 时：

1. 将最小复现变成失败的 regression test。
2. 确认它因正确原因失败。
3. 实施范围最小的修复。
4. 确认 regression test 通过。
5. 重跑原始、未最小化的反馈闭环。

如果没有正确 seam，记录该架构缺口；不要在错误层级写一个制造虚假信心的测试。

## 6. 清理与完成条件

完成前必须确认：

- 原始症状不再复现。
- Regression test 和相关检查通过，或没有正确 seam 的原因已记录。
- 所有 `[DEBUG-...]` instrumentation 已移除。
- 临时 harness、trace 和 prototype 已删除或明确隔离。
- 报告已验证根因、被排除假设和残余风险。

如果故障暴露出浅层抽象、隐藏耦合或不可测试 seam，再建议使用 `codebase-design`；先修复故障，不在证据不足时扩大重构范围。
