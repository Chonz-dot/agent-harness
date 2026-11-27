---
description: 只读执行 Standards 与 Spec 双轴代码审查
argument-hint: "[固定比较点、审查范围或 Spec 路径]"
---

对 ${ARGUMENTS:-当前未提交变更} 执行只读审查。不要修改文件、配置、Git 状态或外部系统。

先读取适用的项目规则，固定审查范围，并确认 diff 非空。若用户提供 commit、branch、tag 或 merge-base，解析后使用同一个比较点完成全部审查；不要在过程中改变基线。

寻找原始需求来源：用户提供的路径、关联 Issue/PRD/Spec、计划或会话中的明确要求。没有可用 Spec 时继续 Standards 审查，并明确写“无可用 Spec”，不要猜测需求。

分别执行两个审查轴，不把一边的通过掩盖另一边的问题：

## Standards

检查：

- 正确性、边界条件和回归风险
- 安全、权限、凭证和输入校验
- 错误处理、并发、资源释放和数据一致性
- 项目记录的 coding、architecture 和 testing standards
- 测试缺口以及实现、测试、配置、文档之间的不一致
- Mysterious Name、Duplicated Code、Feature Envy、Data Clumps、Primitive Obsession、Repeated Switches、Shotgun Surgery、Divergent Change、Speculative Generality、Message Chains 和 Middle Man 等 smells

项目明确规则优先于通用 smell；工具已经确定性强制的格式问题不重复报告。Smell 是判断提示，不是假装成硬性违规。

## Spec

逐项检查：

- 缺失或只完成一部分的需求
- 实现了但行为错误的需求
- 没有被要求的行为和 scope creep
- 验收标准、测试和实现之间的不一致
- Out of scope 是否被意外纳入

每个 Spec finding 引用对应需求来源。没有证据时标为待确认，不把偏好当成需求。

输出要求：

1. 分别在 `## Standards` 和 `## Spec` 下列 Findings，按各自严重度排序，不跨轴合并排名。
2. 每条包含文件路径和行号、影响、证据或复现条件、建议处理方向。
3. 明确区分已验证问题、风险推断和待确认问题。
4. 如果某轴没有发现，明确写“未发现明确问题”，并列出残余风险或尚未执行的验证。
5. 结尾分别汇总两个轴的 finding 数量和最严重问题，不选择跨轴“总冠军”。
6. 不声称执行过实际未执行的命令或测试。
