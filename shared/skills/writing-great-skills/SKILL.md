---
name: writing-great-skills
description: 设计、精简和维护 Agent Skills 的显式参考流程，关注 predictability、触发方式、上下文成本、完成条件与渐进披露。仅在用户明确要求创建或改进 Skill 时调用。
disable-model-invocation: true
---

# Writing Great Skills

Skill 的目标是从随机系统中获得可预测的**过程**。它不保证输出相同，但应让 Agent 每次遵循同一决策框架和完成条件。

## 1. 先决定调用方式

- **Model-invoked**：Agent 必须能自主识别任务，或其他 Skill 必须依赖它。描述中写清功能和不同触发分支；每轮承担 context load。
- **User-invoked**：只有用户需要主动调用。设置 `disable-model-invocation: true`；减少 context load，但用户承担记忆它的 cognitive load。

显式工作流优先 user-invoked。只有自动触发带来持续价值时才使用 model-invoked。用户显式 Skills 多到难以记忆时，再增加一个精简 router，而不是让所有 Skill 自动触发。

## 2. 用 description 控制触发

Model-invoked description 必须回答：

1. Skill 做什么？
2. 哪些真正不同的任务分支应触发它？
3. 哪些关键词能让模型可靠识别？

一个分支只写一次，不堆叠同义触发词。把最能锚定行为的 **leading word** 放在前面，例如 tight loop、seam、tracer bullet。

## 3. 设计信息层级

按 Agent 需要信息的时机组织：

1. **In-skill steps**：必须按顺序执行的动作，每步有可检查的 completion criterion。
2. **In-skill reference**：每次运行都可能需要的定义和规则。
3. **External reference**：仅特定分支需要的细节，通过明确 context pointer 按需读取。

每个分支都需要的内容留在 `SKILL.md`；只服务一个分支的内容移到 `references/`。不要为了文件看起来整齐而拆分，也不要把关键步骤藏在无人会读取的附件中。

## 4. 校准自由度

- 创意和设计任务：给原则、评价维度和反模式，保留多种正确答案。
- 审查和规划：给固定检查轴，但保留判断空间。
- 迁移、发布和文件格式操作：给严格顺序、验证和失败停止条件。

错误代价越高，流程越确定；不要用同一种模板包装所有任务。

## 5. Pruning

逐句检查：删除后是否会改变 Agent 行为？不会就是 **no-op**。

持续清理：

- **Duplication**：同一含义出现在多处。
- **Sediment**：旧行为已经失效，但规则仍留存。
- **Sprawl**：所有内容都相关，却因没有渐进披露而过长。
- **Premature completion**：Agent 在步骤真正完成前急着进入下一步。
- **Negation-only rules**：只说不要做什么，却没有明确目标行为和替代动作。

优先加强 completion criterion；只有后续步骤确实导致抢跑时才拆分 Skill。

## 6. 完成条件

- `name` 与目录匹配，description 明确且不超过规范限制。
- 调用方式与实际使用频率匹配。
- 每个步骤有可检查的完成条件。
- 关键专家知识保留，模型已知的教程内容被删除。
- 条件分支使用渐进披露，引用有明确读取触发器。
- 没有重复、过期、无效或仅装饰性的指令。
- 新增或修改后通过 Harness discovery 和相关验证。
