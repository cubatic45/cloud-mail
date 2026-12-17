import cryptoUtils from '../utils/crypto-utils.js'
import kv from '../const/kv-const.js'

const int = (maximum=Number.MAX_SAFE_INTEGER,minimum=1)=>({type:'integer',minimum,maximum})
const email={type:'string',minLength:3,maxLength:254}
const page={after:int(Number.MAX_SAFE_INTEGER,0),limit:int(50)}
const id=int()
function def(group,name,description,properties,required=Object.keys(properties)){
 return {group,name,description,inputSchema:{type:'object',properties,required,additionalProperties:false}}
}
export const definitions=[
 def('users','list_users','List users and MCP policy by ascending user_id.',page,[]),
 def('users','create_user','Create default-role user. Admin must set the initial password in the web UI.',{email}),
 def('users','set_user_status','Set non-root user status (0 active, 1 banned).',{user_id:id,status:int(1,0)}),
 def('users','generate_invite_code','Issue a default-role invite. Treat code as a secret.',{days:int(30),uses:int(20)}),
 def('users','set_mcp_policy','Set non-root MCP policy (enabled 0 or 1).',{user_id:id,enabled:int(1,0),max_active:int(50),max_daily:int(100)}),
 def('mailboxes','create_mailbox','Add a permanent mailbox to a user.',{user_id:id,email}),
 def('mailboxes','list_all_mailboxes','List permanent mailboxes by ascending account_id.',page,[]),
 def('mailboxes','list_expired_mailboxes','List recently retired or expired test aliases still awaiting cleanup by row id.',page,[]),
 def('mailboxes','disable_mailbox','Disable sending and delivery for a permanent mailbox except the root address.',{account_id:id}),
 def('mailboxes','restore_mailbox','Resume sending and delivery for a disabled permanent mailbox.',{account_id:id})
]
const unavailable={error:'Unavailable, protected or outside policy'}
const lists={
 list_users:'SELECT u.user_id,u.email,u.status,u.type,coalesce(x.enabled,0) enabled,x.max_active,x.max_daily FROM user u LEFT JOIN agent_access x ON u.user_id=x.user_id WHERE u.is_del=0 AND u.user_id>? ORDER BY u.user_id',
 list_all_mailboxes:'SELECT account_id,user_id,email,status FROM account WHERE is_del=0 AND account_id>? ORDER BY account_id',
 list_expired_mailboxes:'SELECT rowid AS id,user_id,address,expires FROM agent_mailbox WHERE expires<=unixepoch() AND rowid>? ORDER BY rowid'
}
export async function manage(env,user,name,args){
 if(!env.admin||user.email!==env.admin) return unavailable
 const schema=definitions.find(d=>d.name===name)?.inputSchema
 if(!schema||!schema.required.every(k=>Object.hasOwn(args,k))||Object.entries(args).some(([k,v])=>{
  if(!Object.hasOwn(schema.properties,k)) return true
  const s=schema.properties[k]
  return s.type==='integer'? !Number.isSafeInteger(v)||v<s.minimum||v>s.maximum :
   typeof v!=='string'||v.length>s.maxLength
 })) return {error:'Invalid arguments'}
 const db=env.db
 const stmt=(sql,...p)=>db.prepare(sql).bind(...p)
 const one=async(...p)=>await stmt(...p).first()||unavailable
 if(Object.hasOwn(lists,name)) return {items:(await stmt(lists[name]+' LIMIT ?',args.after??0,args.limit??20).all()).results}
 const uid=args.user_id
 if(name==='disable_mailbox'||name==='restore_mailbox')
  return one('UPDATE account SET status=? WHERE account_id=? AND is_del=0 AND email<>? COLLATE NOCASE RETURNING account_id,status',Number(name==='disable_mailbox'),args.account_id,env.admin)
 if(name==='set_user_status'){
  const row=await one('UPDATE user SET status=? WHERE user_id=? AND email<>? COLLATE NOCASE AND is_del=0 RETURNING user_id,status',args.status,uid,env.admin)
  if(!row.error&&args.status===1){
   await stmt('UPDATE agent_access SET generation=generation+1 WHERE user_id=?',uid).run()
   await env.kv.delete(kv.AUTH_INFO+uid)
  }
  return row
 }
 if(name==='set_mcp_policy') return one(`INSERT INTO agent_access(user_id,enabled,max_active,max_daily)
 SELECT user_id,?,?,? FROM user WHERE user_id=? AND email<>? COLLATE NOCASE AND is_del=0
 ON CONFLICT(user_id) DO UPDATE SET generation=generation+(enabled<>excluded.enabled),
 enabled=excluded.enabled,max_active=excluded.max_active,max_daily=excluded.max_daily
 RETURNING user_id,enabled,max_active,max_daily`,args.enabled,args.max_active,args.max_daily,uid,env.admin)
 const role=await (name==='create_mailbox'?stmt(`SELECT r.* FROM role r JOIN user u ON u.type=r.role_id
  WHERE u.user_id=? AND u.is_del=0 AND u.status=0`,uid):db.prepare('SELECT * FROM role WHERE is_default=1')).first()
 if(!role) return unavailable
 if(name==='generate_invite_code') return one(`INSERT INTO reg_key(code,count,role_id,user_id,expire_time)
 VALUES(?,?,?,?,datetime('now',?)) RETURNING code,count,expire_time`,crypto.randomUUID().replaceAll('-',''),args.uses,role.role_id,user.user_id,'+'+args.days+' days')
 const address=args.email.toLowerCase()
 const [local,domain]=address.split('@')
 const domains=typeof env.domain==='string'?JSON.parse(env.domain):env.domain
 const allowed=(role.avail_domain||'').toLowerCase().split(',').filter(Boolean)
 if(!/^[a-z0-9][a-z0-9._-]{0,63}@[a-z0-9.-]+$/.test(address)||local.endsWith('.')||address.includes('..')||
   address===env.admin.toLowerCase()||!domains.includes(domain)||(allowed.length&&!allowed.includes(domain))) return unavailable
 const free='NOT EXISTS(SELECT 1 FROM account WHERE email=? COLLATE NOCASE) AND NOT EXISTS(SELECT 1 FROM user WHERE email=? COLLATE NOCASE)'
 if(name==='create_mailbox') return one(`INSERT INTO account(user_id,email,name) SELECT ?,?,?
 WHERE ${free} AND (?<=0 OR (SELECT count(*) FROM account WHERE user_id=? AND is_del=0)<?)
 RETURNING account_id,user_id,email`,uid,address,local,address,address,role.account_count??0,uid,role.account_count??0)
 // Discard the random bootstrap secret. Never accept or disclose a password over MCP.
 const {hash,salt}=await cryptoUtils.hashPassword(crypto.randomUUID())
 const [created]=await db.batch([
  stmt(`INSERT INTO user(email,password,salt,type) SELECT ?,?,?,? WHERE ${free} RETURNING user_id,email`,address,hash,salt,role.role_id,address,address),
  stmt('INSERT INTO account(user_id,email,name) SELECT user_id,email,? FROM user WHERE email=? AND salt=?',local,address,salt)
 ])
 return created.results[0]?{...created.results[0],requires_web_password_setup:true}:unavailable
}
