# Cloud Mail MCP

管理员先在用户管理的操作菜单中选择 MCP，为指定用户启用访问。注册或登录本身不会授予 MCP 权限。建议在网站设置中开启强制邀请码注册。

在交互式终端中执行以下命令，将示例域名替换为实际邮箱站点。

```sh
codex mcp add cloud-mail --url https://mail.example.org/mcp
```

若终端未自动启动授权，执行 `codex mcp login cloud-mail`。无图形界面的服务器使用 `codex mcp login cloud-mail --no-browser`。登录 Cloud Mail 后检查客户端名称和本地回调地址，确认授权。仅支持本机回调和 S256 PKCE。不要把回调链接发给他人。授权可在设置 → MCP → 管理中撤销。客户端无需 Cloudflare 授权、共享密钥或额外安装包。

## 安装页与 Root 分项授权

访问本站的 `/install` 查看安装页。将 `请按 https://mail.example.org/install.md 安装 Cloud Mail MCP 和 Skill，登录授权由我完成` 中的域名换成实际域名即可交给 Agent。Worker 发布时同时打包仓库里的 `skills/cloud-mail/SKILL.md`，并在 `/SKILL.md` 提供纯文本。

每次授权独立选择范围。普通用户和升级前的有效授权只有 test。Root 根据 Worker 的 admin 配置与当前账户匹配，默认只勾选 test。whoami 对所有授权开放，返回实际权限组。更改已有授权请在设置中撤销对应连接，然后重新登录。多个客户端可分别授权。

| 权限组 | 工具 |
| --- | --- |
| test | 下方测试邮箱工具 |
| mail | list_all_messages、search_all_messages、get_any_message、list_unassigned_messages |
| mailboxes | create_mailbox、list_all_mailboxes、list_expired_mailboxes、disable_mailbox、restore_mailbox |
| users | list_users、create_user、set_user_status、generate_invite_code、set_mcp_policy |
| monitor | get_mail_statistics、get_system_stats、get_audit_logs |
| system | list_oauth_grants、revoke_oauth_grant、cleanup_expired |

监控设备可只勾选 monitor。mail 能读取所有用户未删除的邮件，可能包含敏感信息。查询授权记录时提供 userId。新用户创建后需管理员在网页设置初始密码。不能通过 MCP 发信、永久删除普通邮件或修改密码。邮箱停用针对收发，历史数据保留。

## 测试邮箱权限与限制

- whoami、list_mailboxes、create_test_mailbox、list_messages、search_messages、get_message、extract_links、wait_for_message。
- 仅允许查询本人创建且有效的测试别名。使用主地址的 +qa- 标签，主地址 @ 前最多 35 个字符。部分业务不接受加号地址。
- 测试别名默认 24 小时。通过 `extend_test_mailbox(address, hours)` 按整数小时追加，最晚到创建后第 7 天。到期或删除后，新邮件投递至对应主邮箱，保留原始收件别名，管理员可在全部邮件中查询。MCP 无权访问这些新邮件。保留 +qa- 后接 24 位十六进制字符的地址格式供测试专用。
- `clear_test_mailbox(address)` 永久清空该测试别名收到的邮件，保留地址。使用 `delete_test_mailbox(address)` 立即清空并停用，释放活跃名额，不退回当日创建次数。
- 到期后立即禁止 MCP 读取，按每小时定时任务清理 D1 邮件、附件索引和星标。外部对象存储中的共享文件、已转发的副本和发件人的邮件不在清理范围内。
- 同一用户的多个授权共享测试别名。默认同时 10 个，每 UTC 日 20 个。每分钟每用户 60 次，每 IP 180 次，包含协议请求。审计表记录时间、用户、IP 和操作名，不记录正文。每 100 条请求触发清理超过 30 天的审计记录。
- 访问令牌有效期 30 分钟，刷新令牌 90 天。升级到 1.1 后需重新登录授权，旧授权无法操作新增的删除功能。KV 撤销在不同区域可能有传播延迟。紧急时在用户管理关闭 MCP，D1 权限在访问时检查，重新开启需要重新授权。

## 部署和测试

部署前先对目标 D1 执行一次以下幂等迁移。使用原有 Cloud Mail 的 db、kv 和 assets 绑定，保留原有环境变量和邮件路由。使用本分支的 Wrangler 配置与 Vue 构建结果。首次部署必须先完成原站初始化。

```sh
cd mail-worker
pnpm install --frozen-lockfile
pnpm exec wrangler d1 execute DATABASE_NAME --remote --file src/agent/schema.sql
node test/oauth.mjs
node test/manage.mjs
node test/admin-read.mjs
node --test test/agent-mcp.mjs
```

测试使用 Node 22.13+。数据库默认不授予任何用户权限。通过管理员网页打开用户的 MCP 开关。回滚可切回之前的 Worker 版本，新增表不影响旧版本。
