import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {manage} from '../src/agent/manage.js'
const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync('src/agent/schema.sql','utf8'))
sql.exec(`CREATE TABLE user(user_id INTEGER PRIMARY KEY,email,password,salt,type,status DEFAULT 0,is_del DEFAULT 0);
CREATE TABLE account(account_id INTEGER PRIMARY KEY,user_id,email,name,status DEFAULT 0,is_del DEFAULT 0);
CREATE TABLE role(role_id,is_default,avail_domain,account_count);
CREATE TABLE reg_key(code,count,role_id,user_id,expire_time);
INSERT INTO role VALUES(1,1,'',2);
INSERT INTO user(user_id,email,type) VALUES(1,'root@example.org',1);
INSERT INTO account(user_id,email) VALUES(1,'root@example.org');`)
const env={admin:'root@example.org',domain:['example.org'],kv:{delete:k=>assert.equal(k,'auth-uid:2')},db:{
 prepare(q){
  const s=sql.prepare(q)
  const bind=(...args)=>({all:()=>({results:s.all(...args)}),first:()=>s.get(...args),run:()=>s.run(...args)})
  return {...bind(),bind}
 },batch:ops=>ops.map(op=>op.all())
}}
const run=(name,args={})=>manage(env,{user_id:1,email:env.admin},name,args)
assert.ok((await manage(env,{email:'someone'},'list_users',{})).error)
assert.ok((await run('create_user',{email:'bad@example.net'})).error)
const created=await run('create_user',{email:'a@example.org'})
assert.equal(created.user_id,2)
assert.equal(created.password,undefined)
assert.ok((await run('create_user',{email:'a@example.org'})).error)
assert.equal((await run('create_mailbox',{user_id:2,email:'b@example.org'})).account_id,3)
assert.ok((await run('create_mailbox',{user_id:2,email:'c@example.org'})).error)
assert.ok((await run('disable_mailbox',{account_id:1})).error)
assert.equal((await run('disable_mailbox',{account_id:3})).status,1)
assert.equal((await run('restore_mailbox',{account_id:3})).status,0)
assert.ok((await run('set_user_status',{user_id:1,status:1})).error)
const policy={enabled:1,max_active:3,max_daily:4}
assert.ok((await run('set_mcp_policy',{user_id:1,...policy})).error)
assert.equal((await run('set_mcp_policy',{user_id:2,...policy})).enabled,1)
assert.equal((await run('set_mcp_policy',{user_id:2,...policy,enabled:0})).enabled,0)
assert.equal((await run('set_user_status',{user_id:2,status:1})).status,1)
assert.equal((await run('generate_invite_code',{days:7,uses:2})).count,2)
assert.equal((await run('list_users')).items.length,2)
assert.equal((await run('list_all_mailboxes')).items.length,3)
assert.equal((await run('list_expired_mailboxes')).items.length,0)
console.log('management passed')
