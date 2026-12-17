// Reserve only the exact generated namespace. Other +tags keep Cloud Mail behavior.
export async function acceptsAlias(db,address,account) {
 if(!/^[^+@]+\+qa-[0-9a-f]{24}@[^@]+$/i.test(address)) return true
 if(!account) return false
 // Delivery follows the owning primary mailbox even after the MCP lease ends.
 // Check the primary address and account independently of the alias table.
 return !!await db.prepare(`SELECT 1 FROM account a JOIN user u ON u.user_id=a.user_id
 WHERE a.email=? COLLATE NOCASE AND a.user_id=? AND a.account_id=?
 AND a.status=0 AND a.is_del=0 AND u.status=0 AND u.is_del=0`)
 .bind(address.replace(/\+qa-[0-9a-f]{24}@/i,'@'),account.userId,account.accountId).first()
}

// D1 batch is atomic. Keep the expired alias row through the UTC creation day for quota accounting.
export async function purge(db,uid,address,retire=false) {
 const scheduled=uid===undefined
 const where=scheduled?'m.expires<=unixepoch() AND unixepoch(e.create_time)<m.expires':`m.user_id=? AND m.address=? AND m.expires>unixepoch()
 AND EXISTS(SELECT 1 FROM agent_access x WHERE x.user_id=m.user_id AND x.enabled=1)`
 const ids=`SELECT e.email_id FROM agent_mailbox m JOIN email e ON
 e.user_id=m.user_id AND e.account_id=m.account_id AND e.to_email=m.address COLLATE NOCASE
 WHERE e.type=0 AND ${where}`
 const stmt=sql=>scheduled?db.prepare(sql):db.prepare(sql).bind(uid,address)
 const ops=['attachments','star','email'].map(table=>stmt(`DELETE FROM ${table} WHERE email_id IN (${ids})`))
 if(retire) ops.push(stmt(`UPDATE agent_mailbox AS m SET expires=unixepoch() WHERE ${where}`))
 if(scheduled) ops.push(db.prepare('DELETE FROM agent_mailbox WHERE expires<unixepoch()-86400'))
 const result=await db.batch(ops)
 if(retire&&!result[3].meta.changes) return {error:'Mailbox unavailable'}
 return {deleted_messages:result[2].meta.changes,retired:retire}
}
