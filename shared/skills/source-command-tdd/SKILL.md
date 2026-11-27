---
name: source-command-tdd
description: 以 seam-first、behavior-first 的 red-green 流程实现功能或修复 Bug；用户明确要求 TDD、test-first 或 regression test 时使用。
---

# Seam-first TDD

TDD 用 tight red → green feedback loop 驱动一个个 tracer-bullet vertical slices。目标是得到能长期保护行为的测试，不是追求任意覆盖率数字。

## 1. 选择测试 seam

开始前读取项目规则、现有测试和领域语言。写明本次要保护的外部行为，以及调用方可以观察它的最高稳定 seam。

优先级通常是：

1. 用户或外部调用方可见的接口。
2. 跨层 integration seam。
3. 纯逻辑的 public module interface。

避免 private method、内部调用次数、临时数据结构和只为测试暴露的入口。重大工作在计划阶段与用户确认关键 seams；不要为每个普通断言重复打断用户。

## 2. 写一个 red-capable test

一次只写一个测试。它必须：

- 描述调用方关心的行为，而不是实现步骤。
- 使用独立的 expected value，例如规范中的 worked example 或已知字面量。
- 在没有实现或存在 Bug 时因正确原因失败。
- 能在合理时间内稳定重复运行。

先运行并记录失败信号。测试一开始就通过、因语法错误失败，或无法捕获目标行为，都不算 Red。

## 3. 最小 Green

只实现让当前测试通过所需的行为，不提前满足尚未出现的场景，不增加 speculative abstraction。运行当前测试，再运行受影响范围内的相关测试。

Green 后可做保持行为不变的小型整理；结构性重构必须由现有行为测试保护，并遵守项目计划与确认边界。

## 4. 以 vertical slices 重复

每轮都是：

```text
one behavior → one failing test → minimal implementation → green
```

不要先批量写完所有测试，再批量实现。上一轮获得的实现知识应影响下一轮测试和设计。一个完成的 slice 应能通过 public seam 独立演示或验证。

## 测试反模式

- **Implementation-coupled**：mock 自有内部模块、测试 private method、断言调用次数或顺序。
- **Tautological**：expected value 用与实现相同的算法重新计算，测试按构造必然通过。
- **Horizontal slicing**：一次写完所有层或所有测试，验证的是想象中的结构而非逐步发现的行为。
- **Wrong-seam regression**：真实故障需要跨调用链，却只在过浅 unit seam 写测试。
- **Coverage chasing**：为提高百分比添加没有失败价值的测试。

覆盖率用于发现未检查区域，不作为跨项目统一门槛。金融、安全或核心逻辑需要更强验证时，根据风险和行为清单定义要求，而不是默认 80% 或 100%。

## Mock 边界

只在真实系统边界使用 mock 或 fake，例如第三方 API、不可控时间、随机性和昂贵外部资源。优先真实测试数据库、本地替代实现或 in-memory adapter。

不要 mock 自己拥有的内部 collaborators。若不大量 mock 就无法测试，先用 `codebase-design` 检查 seam 是否放错。

## 完成条件

- 每个新增行为都曾出现可信 Red，并在实现后变 Green。
- 测试通过稳定 public seam 验证行为，能够承受内部重构。
- Expected values 独立于实现算法。
- 相关测试、类型检查和项目要求的确定性验证全部通过。
- 没有为了覆盖率制造低价值测试。
- 报告实际运行的命令、结果和未覆盖的残余风险。
