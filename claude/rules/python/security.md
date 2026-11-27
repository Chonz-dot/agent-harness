---
paths:
  - "**/*.py"
  - "**/*.pyi"
---
# Python Security

> This file extends [common/security.md](../common/security.md) with Python specific content.

- 必需的 secret 用 `os.environ["NAME"]` 读取，缺失即在启动时失败；不要用 `.get(name, "")` 静默降级
- 静态扫描用 `bandit -r <源码目录>`
