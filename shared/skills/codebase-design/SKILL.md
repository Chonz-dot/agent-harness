---
name: codebase-design
description: 使用 deep module、seam、adapter、leverage 和 locality 设计或重构模块。架构设计、接口收敛、测试边界、过度分层或 AI 难以导航代码时使用。
---

# Codebase Design

设计 **deep modules**：用小而稳定的 interface 隐藏大量行为，把变化和验证集中在清晰 seam 后面。

## 共同语言

- **Module**：具有 interface 和 implementation 的代码单元，可大可小。
- **Interface**：调用方必须知道的全部事实，包括输入输出、invariant、顺序、错误模式、配置和性能特征。
- **Implementation**：隐藏在 interface 后的行为。
- **Depth**：调用方每学习一单位 interface 能获得多少能力。
- **Seam**：无需修改调用处即可替换行为的位置，也是测试观察行为的位置。
- **Adapter**：在 seam 上满足 interface 的具体实现。
- **Leverage**：一个实现服务多个调用方和测试的复用收益。
- **Locality**：变更、故障、知识和验证集中在一个位置。

领域名称继续使用项目自己的 `CONTEXT.md`；上面术语只用于讨论架构形状。

## 判断模块是否够深

### Deletion test

想象删除这个 module：

- 复杂度消失，说明它可能只是 middleman。
- 复杂度重新散落到多个调用方，说明它正在提供 leverage 和 locality。

### Interface test

Interface 应是调用方和测试共同跨越的 seam。若测试必须绕过 interface 查看内部状态，优先怀疑 module 形状或 seam 位置，而不是立即暴露更多内部细节。

### Adapter test

> One adapter means a hypothetical seam; two adapters mean a real one.

只有真实变化需要 seam 时才引入 adapter。常见的两个实现是 production adapter 与有意义的 local/test adapter；不要为了“可能有一天替换”增加间接层。

## 深化原则

设计或重构时检查：

1. 能否减少 entry points、参数和调用顺序要求？
2. 能否把跨调用方重复的 invariant、fallback 和 orchestration 收进 module？
3. 依赖属于哪类？
   - In-process：直接放在 module 内测试。
   - Local-substitutable：使用真实的本地替代实现。
   - Remote but owned：在 seam 定义 port，使用 production 与 in-memory adapters。
   - True external：注入最小 port，在系统边界 mock。
4. 重构后是否能通过新 interface 验证完整行为？
5. 新抽象是否解决已经观察到的变化或故障，而不是 speculative generality？

测试采用 **replace, not layer**：新 interface 测试已覆盖行为后，删除只锁定旧内部结构的测试，不长期叠加两套测试。

## Design it twice

重大 interface 决策至少提出两个明显不同的方案，例如：

- 最小 interface，最大化每个 entry point 的 leverage。
- 优化最常见调用方，让默认路径最简单。
- 仅在真实扩展需求存在时，提供更灵活的 interface。

比较 depth、locality、seam placement、错误模式和迁移成本，给出明确推荐。讨论或计划请求只输出方案；获得实施确认前不修改代码。

## 防止过度设计

- 不因文件短小就合并，也不因文件较长就拆分；判断 interface 是否创造 leverage。
- 不把每个 class、service 或 repository 都变成 port。
- 不为测试暴露内部 seam 到外部 interface。
- 不新增只转发参数和返回值的 wrapper。
- 不以代码行数衡量 depth。
