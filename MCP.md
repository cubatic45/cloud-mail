# Cloud Mail MCP

管理员先在用户管理的操作菜单中选择 MCP，为指定用户启用访问。注册或登录本身不会授予 MCP 权限。建议在网站设置中开启强制邀请码注册。

在交互式终端中执行以下命令，将示例域名替换为实际邮箱站点。

```sh
codex mcp add cloud-mail --url https://mail.example.org/mcp
```

若终端未自动启动授权，执行 `codex mcp login cloud-mail`。无图形界面的服务器使用 `codex mcp login cloud-mail --no-browser`。登录 Cloud Mail 后检查客户端名称和本地回调地址，确认授权。仅支持本机回调和 S256 PKCE。不要把回调链接发给他人。授权可在设置 → MCP → 管理中撤销。客户端无需 Cloudflare 授权、共享密钥或额外安装包。

## 权限与限制

- whoami、list_mailboxes、create_test_mailbox、list_messages、search_messages、get_message、extract_links、wait_for_message。
- 仅允许查询本人创建且有效的测试别名。使用主地址的 +qa- 标签，主地址 @ 前最多 35 个字符。部分业务不接受加号地址。
- 别名的 MCP 读取权限为 24 小时。到期后仍可投递到原邮箱，邮件遵循原站保留策略。MCP 无普通邮件读取、发信、删除或管理权限。
- 同一用户的多个授权共享测试别名。默认同时 10 个，每 UTC 日 20 个。每分钟每用户 60 次，每 IP 180 次，包含协议请求。审计表记录时间、用户、IP 和操作名，不记录正文。每 100 条请求触发清理超过 30 天的审计记录。
- 访问令牌有效期 30 分钟，刷新令牌 30 天。KV 撤销在不同区域可能有传播延迟。紧急时在用户管理关闭 MCP，D1 权限在访问时检查，重新开启需要重新授权。

## 部署和测试

部署前先对目标 D1 执行一次以下幂等迁移。使用原有 Cloud Mail 的 db、kv 和 assets 绑定，保留原有环境变量和邮件路由。使用本分支的 Wrangler 配置与 Vue 构建结果。首次部署必须先完成原站初始化。

```sh
cd mail-worker
pnpm install --frozen-lockfile
pnpm exec wrangler d1 execute DATABASE_NAME --remote --file src/agent/schema.sql
node test/oauth.mjs
node --test test/agent-mcp.mjs
```

测试使用 Node 22.13+。数据库默认不授予任何用户权限。通过管理员网页打开用户的 MCP 开关。回滚可切回之前的 Worker 版本，新增表不影响旧版本。
