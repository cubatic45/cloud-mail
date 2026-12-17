// node --test test/agent-mcp.mjs (Node 22.13+)
import { acceptsAlias, purge } from '../src/agent/lifecycle.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {handleMcp} from '../src/agent/tools.js'

test('MCP quotas, isolation, disabled users and transport',async()=>{
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('../src/agent/schema.sql',import.meta.url),'utf8'))
 sql.exec(`
 CREATE TABLE attachments(email_id); CREATE TABLE star(email_id);
 CREATE TABLE user(user_id,email,status,is_del);
 CREATE TABLE account(account_id,user_id,email,status,is_del);
 CREATE TABLE email(email_id,user_id,account_id,to_email,type,status,is_del,subject,text,content,create_time,send_email);
 INSERT INTO user VALUES (1,'a@example.org',0,0),(2,'b@example.org',0,0);
 INSERT INTO account VALUES(11,1,'a@example.org',0,0),(12,2,'b@example.org',0,0);
 INSERT INTO agent_access(user_id,enabled,max_active,max_daily) VALUES(1,1,1,2),(2,1,10,20);`)
 const env={db:{batch:ops=>ops.map(op=>op.run()),prepare(query){
  const q=sql.prepare(query)
  return {run:()=>({meta:q.run()}),bind(...p){ return {
   first:()=>q.get(...p),all:()=>({results:q.all(...p)}),run:()=>({meta:q.run(...p)})
  }}}
 }}}
 async function rpc(uid,name,args={},method='tools/call'){
  const response=await handleMcp(new Request('https://example.org/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params:{name,arguments:args}})}),env,uid)
  if(response.status!==200)return response.status
  const {result,error}=await response.json()
  return result?.content?JSON.parse(result.content[0].text):result||error
 }
 assert.equal((await rpc(1,null,{},'tools/list')).tools.length,11)
 assert.equal((await rpc(1,'whoami')).email,'a@example.org')
 assert.equal(await rpc(3,'whoami'),403)
 const {address}=await rpc(1,'create_test_mailbox')
 assert.match(address,/^a\+qa-[a-f0-9]{24}@example\.org$/)
 assert.ok((await rpc(1,'create_test_mailbox')).error)
 assert.equal((await rpc(1,'list_mailboxes')).mailboxes.length,1)
 assert.equal((await rpc(2,'list_mailboxes')).mailboxes.length,0)
 assert.ok((await rpc(2,'list_messages',{address})).error)
 for(const [id,uid,aid,addr] of [[1,1,11,address],[2,1,11,'a@example.org'],[3,2,12,address],[4,1,12,address]]){
  sql.prepare("INSERT INTO email VALUES(?,?,?,?,0,0,0,'Smoke','ok https://example.org',null,null,'sender@example.org')").run(id,uid,aid,addr)
 }
 assert.equal((await rpc(1,'list_messages',{address})).messages.length,1)
 assert.equal((await rpc(1,'wait_for_message',{address,subject:'smoke'})).after,1)
 assert.equal((await rpc(1,'extract_links',{address,id:1})).links[0],'https://example.org/')
 assert.ok((await rpc(1,'get_message',{address,id:2})).error)
 assert.ok((await rpc(2,'get_message',{address,id:1})).error)
 assert.equal((await rpc(1,'get_message',{address,id:1,userId:2})).code,-32602)
 const account={userId:1,accountId:11}
 assert.ok(await acceptsAlias(env.db,address,account))
 assert.ok(await acceptsAlias(env.db,'a+ordinary@example.org',account))
 assert.equal(await acceptsAlias(env.db,address,{...account,userId:2}),false)
 for(const n of ['clear_test_mailbox','delete_test_mailbox','extend_test_mailbox']){
  const extra=n==='extend_test_mailbox'?{hours:1}:{}
  assert.ok((await rpc(2,n,{address,...extra})).error)
  assert.ok((await rpc(1,n,{address:'a@example.org',...extra})).error)
 }
 const before=sql.prepare('SELECT created,expires FROM agent_mailbox').get()
 assert.equal((await rpc(1,'extend_test_mailbox',{address,hours:1})).expires,before.expires+3600)
 assert.equal((await rpc(1,'extend_test_mailbox',{address,hours:168})).expires,before.created+604800)
 sql.exec('INSERT INTO attachments VALUES (1),(2); INSERT INTO star VALUES (1),(2)')
 assert.equal((await rpc(1,'clear_test_mailbox',{address})).deleted_messages,1)
 for(const table of ['attachments','star']) assert.equal(sql.prepare('SELECT email_id FROM '+table).get().email_id,2)
 assert.equal((await rpc(1,'list_messages',{address})).messages.length,0)
 const insert=addr=>sql.prepare('INSERT INTO email(email_id,user_id,account_id,type,to_email) VALUES(5,1,11,0,?)').run(addr)
 insert(address)
 assert.equal((await rpc(1,'delete_test_mailbox',{address})).deleted_messages,1)
 assert.ok(await acceptsAlias(env.db,address,account))
 sql.prepare('INSERT INTO email(email_id,user_id,account_id,type,to_email,create_time) VALUES(6,1,11,0,?,CURRENT_TIMESTAMP)').run(address)
 assert.ok((await rpc(1,'list_messages',{address})).error)
 const next=await rpc(1,'create_test_mailbox')
 assert.ok(next.address)
 insert(next.address)
 sql.exec("UPDATE email SET create_time=datetime('now','-2 minutes') WHERE email_id=5")
 sql.exec("UPDATE agent_mailbox SET expires=unixepoch()-1")
 sql.prepare("INSERT INTO email(email_id,user_id,account_id,type,to_email,create_time) VALUES(7,1,11,0,?,datetime('now','-1 second'))").run(next.address)
 assert.equal((await purge(env.db)).deleted_messages,1)
 assert.equal(sql.prepare('SELECT count(*) n FROM email').get().n,5)
 assert.equal(sql.prepare('SELECT count(*) n FROM email WHERE email_id IN (6,7)').get().n,2)
 assert.ok((await rpc(1,'list_messages',{address:next.address})).error)
 assert.ok(await acceptsAlias(env.db,next.address,account))
 sql.exec('UPDATE agent_mailbox SET expires=0')
 assert.ok((await rpc(1,'create_test_mailbox')).error)
 sql.exec('UPDATE user SET status=1 WHERE user_id=1')
 assert.equal(await rpc(1,'whoami'),403)
 sql.exec('UPDATE agent_access SET enabled=0 WHERE user_id=2')
 assert.equal(await rpc(2,'whoami'),403)
})
