CREATE TABLE IF NOT EXISTS agent_access (
 user_id INTEGER PRIMARY KEY,
 enabled INTEGER NOT NULL DEFAULT 0,
 max_active INTEGER NOT NULL DEFAULT 10,
 max_daily INTEGER NOT NULL DEFAULT 20,
 generation INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS agent_mailbox (
 address TEXT PRIMARY KEY,
 user_id INTEGER NOT NULL,
 account_id INTEGER NOT NULL,
 created INTEGER NOT NULL DEFAULT (unixepoch()),
 expires INTEGER NOT NULL DEFAULT (unixepoch()+86400)
);
CREATE INDEX IF NOT EXISTS agent_mailbox_owner ON agent_mailbox(user_id,expires);
CREATE TABLE IF NOT EXISTS agent_audit (
 id INTEGER PRIMARY KEY,
 user_id INTEGER NOT NULL,
 ip TEXT NOT NULL,
 operation TEXT NOT NULL,
 created INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS agent_audit_owner ON agent_audit(user_id,created);
CREATE INDEX IF NOT EXISTS agent_audit_ip ON agent_audit(ip,created);
CREATE INDEX IF NOT EXISTS agent_audit_time ON agent_audit(created);
