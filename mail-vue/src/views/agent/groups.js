export function groups(zh) {
  return zh ? {
    test: ['测试邮箱', '查看配额，创建、读取、延期、清空或删除测试别名。清空、删除或到期将永久清理测试邮件。'],
    mail: ['全部邮件 · 只读', '搜索和读取所有用户的邮件及无人收件箱，可能包含私人信息。'],
    mailboxes: ['正式邮箱管理', '查看邮箱，创建、停用和恢复正式邮箱。'],
    users: ['用户管理', '查看、创建或停用用户，生成邀请码，调整 MCP 权限和配额。'],
    monitor: ['监控 · 只读', '查看统计数据和审计记录。'],
    system: ['系统管理', '查看和撤销应用授权，清理过期测试邮箱。']
  } : {
    test: ['Test mailboxes', 'View quotas, create, read, extend, clear or delete test aliases. Clearing, deleting or expiry permanently removes test mail.'],
    mail: ['All mail · Read only', 'Search and read private messages for all users, including unassigned mail.'],
    mailboxes: ['Manage mailboxes', 'List, create, disable and restore regular mailboxes.'],
    users: ['Manage users', 'List, create or suspend users, issue invitations and change MCP access and quotas.'],
    monitor: ['Monitoring · Read only', 'View statistics and audit logs.'],
    system: ['Manage system', 'View and revoke app grants and clean up expired test mailboxes.']
  }
}
