// node --test test/agent-mcp.mjs (Node 22.13+)
import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {handleMcp} from '../src/agent/tools.js'

test('MCP quotas, isolation, disabled users and transport',async()=>{
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('../src/agent/schema.sql',import.meta.url),'utf8'))
 sql.exec(`
 CREATE TABLE user(user_id,email,status,is_del);
 CREATE TABLE account(account_id,user_id,email,status,is_del);
 CREATE TABLE email(email_id,user_id,account_id,to_email,type,status,is_del,subject,text,content,create_time,send_email);
 INSERT INTO user VALUES (1,'a@example.org',0,0),(2,'b@example.org',0,0);
 INSERT INTO account VALUES(11,1,'a@example.org',0,0),(12,2,'b@example.org',0,0);
 INSERT INTO agent_access(user_id,enabled,max_active,max_daily) VALUES(1,1,1,2),(2,1,10,20);`)
 const env={db:{prepare(query){
  const q=sql.prepare(query)
  return {bind(...p){ return {
   first:()=>q.get(...p),all:()=>({results:q.all(...p)}),run:()=>({meta:q.run(...p)})
  }}}
 }}}
 async function rpc(uid,name,args={},method='tools/call'){
  const response=await handleMcp(new Request('https://example.org/mcp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params:{name,arguments:args}})}),env,uid)
  if(response.status!==200)return response.status
  const {result,error}=await response.json()
  return result?.content?JSON.parse(result.content[0].text):result||error
 }
 assert.equal((await rpc(1,null,{},'tools/list')).tools.length,8)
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
 sql.exec('UPDATE agent_mailbox SET expires=0')
 assert.ok((await rpc(1,'list_messages',{address})).error)
 assert.ok((await rpc(1,'create_test_mailbox')).address)
 sql.exec('UPDATE agent_mailbox SET expires=0')
 assert.ok((await rpc(1,'create_test_mailbox')).error)
 sql.exec('UPDATE user SET status=1 WHERE user_id=1')
 assert.equal(await rpc(1,'whoami'),403)
 sql.exec('UPDATE agent_access SET enabled=0 WHERE user_id=2')
 assert.equal(await rpc(2,'whoami'),403)
})
