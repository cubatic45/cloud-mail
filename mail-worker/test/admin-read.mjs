import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {rootCall,rootTools} from '../src/agent/root.js'
const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync('src/agent/schema.sql','utf8'))
sql.exec(`CREATE TABLE email(email_id,user_id,account_id,send_email,to_email,subject,text,content,create_time,type,status,is_del);
CREATE TABLE user(is_del);CREATE TABLE account(is_del);
CREATE TABLE star(email_id); CREATE TABLE attachments(email_id);
INSERT INTO email VALUES(1,0,0,'sender','test','X','Hello','',CURRENT_TIMESTAMP,0,7,0),
(2,5,1,'b','c','subject','secret','',CURRENT_TIMESTAMP,0,0,1);
INSERT INTO agent_audit(user_id,operation,ip) VALUES(1,'whoami','localhost');`)
const env={admin:'admin@example.org',db:{
 prepare(query){
  const q=sql.prepare(query)
  const bind=(...args)=>({first:()=>q.get(...args),all:()=>({results:q.all(...args)}),run:()=>({meta:q.run(...args)})})
  return {...bind(),bind}
 },batch:ops=>ops.map(op=>op.run())
},OAUTH_PROVIDER:{listUserGrants:async()=>({items:[{id:'g',metadata:{groups:['system']},secret:'not-visible'}]}),revokeGrant:async(id,uid)=>assert.deepEqual([id,uid],['g','1'])}}
const run=(name,args={})=>rootCall(env,{email:env.admin},rootTools.find(t=>t.name===name),args)
for(const name of ['list_all_messages','list_unassigned_messages','search_all_messages','get_audit_logs']){
 const {items}=await run(name,name==='search_all_messages'?{subject:'x',recipient:'test',since:1}:{})
 assert.equal(items.length,1)
 assert.equal(items[0].text,undefined)
}
assert.equal((await run('get_any_message',{id:1})).text,'Hello')
assert.ok((await run('get_any_message',{id:2})).error)
assert.equal((await run('get_mail_statistics')).total,1)
assert.equal((await run('get_system_stats')).active_aliases,0)
assert.equal((await run('list_oauth_grants',{userId:1})).grants[0].secret,undefined)
assert.ok((await run('revoke_oauth_grant',{userId:1,grantId:'g'})).revoked)
assert.equal((await run('cleanup_expired')).deleted_messages,0)
console.log('Root reads, grants and cleanup passed')
