---
description: 通过 seam-first、behavior-first 的 red-green 流程实施变更
argument-hint: "[要实现或修复的行为]"
---

加载并完整遵循 `source-command-tdd` Skill，使用 `$ARGUMENTS` 作为目标行为。

先选择稳定 public seam，再按一个 behavior、一个可信 Red、最小 Green 的 vertical slices 推进。不要使用固定 coverage 百分比代替行为验证。
