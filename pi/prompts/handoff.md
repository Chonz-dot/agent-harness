---
description: 为跨会话任务创建或更新 PROGRESS.md
argument-hint: "[任务名或下一会话重点]"
---

为当前跨会话任务整理交接，任务说明：${ARGUMENTS:-沿用当前任务}。

在项目根目录创建或更新 `PROGRESS.md`；如果当前目录不是项目或任务不值得跨会话维护，先说明并不要制造无用文档。不得写入凭证、token、签名 URL、个人身份信息或无关的完整工具输出。

保留以下结构：

```markdown
# 进度 - <任务名>
## Destination / 当前目标
## 当前状态
## 当前假设（标注未验证/已验证）
## 已排除（附证据，避免后续重复排查）
## 不能改的决策
## Frontier / 下一步（含 blocking edges）
## Fog of war
## Out of scope
## 建议下一会话调用的 Skills
## 会话记录（做了什么 / 验证了什么 / 从哪继续）
```

定义：

- Destination 是本轮最终要达到的可验证状态。
- Frontier 只列依赖已满足、当前可推进的工作。
- Fog of war 保存已知存在但暂时无法准确描述的问题；能够清楚表述后再移到 Frontier。
- Out of scope 保存明确不属于本轮 Destination 的内容。

不要复制已经记录在 Spec、ADR、Issue、Commit 或 Diff 中的细节；改为引用路径、URL 或 commit。`建议下一会话调用的 Skills` 只列与 Frontier 直接相关的 Skill，并说明用途。

只记录能帮助下一会话继续工作的事实、决策和验证证据。完成后简要说明写入路径和最重要的下一步。
