---
name: domain-modeling
description: 建立和收敛项目领域语言，维护 CONTEXT.md 词汇表，并在真正重要时记录 ADR。业务术语模糊、冲突、跨模块漂移或需要明确领域边界时使用。
---

# Domain Modeling

这是主动收敛领域模型的流程，不是把实现说明复制到文档。普通任务只读取现有词汇；只有正在改变术语、概念关系或重要决策时才使用本 Skill。

## 调查与澄清

1. 读取适用的 `CONTEXT.md`、`CONTEXT-MAP.md` 和相关 ADR。
2. 用户用词与词汇表冲突时立即指出，并询问哪个定义正确。
3. 遇到模糊或重载词时提出精确 canonical term，例如区分 Account、Portfolio、Position、Order、Fill 和 Trade。
4. 用具体边界场景压力测试概念关系，包括缺失数据、部分完成、撤销、跨时区和生命周期转换。
5. 对照代码、schema 和 API；发现“文档说 X、实现做 Y”时报告矛盾，不自行选择真相。
6. 每次只解决一个关键术语或关系；事实从环境调查，业务取舍由用户决定。

讨论模式下先提出文档更新建议，等待确认后再写文件。

## `CONTEXT.md` 只保存领域词汇

单一领域通常在仓库根目录维护一个 `CONTEXT.md`。只有明确存在多个 bounded contexts 时才增加 `CONTEXT-MAP.md` 和局部词汇表。文件按需创建，不预建空结构。

推荐格式：

```markdown
# <Context Name>

<一两句话说明这个领域。>

## Language

**Canonical Term**:
<一两句话定义它是什么。>
_Avoid_: <容易混淆的替代词>
```

规则：

- 一个概念只选一个 canonical term。
- 定义“它是什么”，不描述类名、表名、endpoint 或实现步骤。
- 只记录项目特有的业务概念；一般编程术语不进入词汇表。
- 定义保持一两句话，必要时使用具体场景验证，而不是把场景全部写入词汇表。

## ADR 必须稀缺

只有同时满足以下三项才建议 ADR：

1. **Hard to reverse**：未来改变代价明显。
2. **Surprising without context**：只看代码会误以为这是错误或不合理选择。
3. **Real trade-off**：确实比较过有意义的替代方案。

ADR 默认放在 `docs/adr/NNNN-slug.md`，采用最小格式：

```markdown
# <Decision title>

<背景、决定和原因，通常一个短段落即可。>
```

只有确有价值时才增加 Status、Considered Options 或 Consequences。不要用 ADR 记录易撤销选择、显而易见实现或临时任务状态。

## 完成条件

- 用户与代码使用的 canonical terms 没有未说明冲突。
- `CONTEXT.md` 只含领域语言，不含实现细节或任务进度。
- 关键边界经过具体场景验证。
- ADR 满足三项门槛；不满足时没有制造文档。
- 所有修改都通过 diff 审查，未覆盖用户已有的无关内容。
