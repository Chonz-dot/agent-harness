# Security

红线（任何提交前）：

- **不硬编码任何 secret**（API key、私钥、token）——一律环境变量或 secret manager，启动时校验存在
- **SQL 一律参数化查询**
- **不信任外部数据**：API 响应、用户输入、文件内容在系统边界处校验
- **错误信息不泄漏敏感数据**
- **疑似泄露的 secret 立即轮换**

发现安全问题：停下 → 用 **security-reviewer** agent → CRITICAL 修复后才继续 → 轮换暴露的 secret → 排查全库同类问题
