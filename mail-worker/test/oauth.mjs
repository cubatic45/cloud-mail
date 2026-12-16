// Run node test/oauth.mjs after pnpm install. Uses local fixtures only.
import {execFileSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const temp=mkdtempSync(join(tmpdir(),'mail-oauth-'))
writeFileSync(join(temp,'runtime.js'),'export class WorkerEntrypoint {}')
const entry=join(temp,'app.mjs')
execFileSync('./node_modules/.bin/esbuild',['--bundle','--format=esm','--platform=node',
	'--alias:cloudflare:workers='+join(temp,'runtime.js'),'--outfile='+entry],{
	input:"export {agentFetch} from './src/agent/oauth'; export {default as jwt} from './src/utils/jwt-utils';"
})
const {agentFetch,jwt}=await import(entry)
rmSync(temp,{recursive:true})
const origin='https://mail.example.com', store=new Map()
let enabled=true
const env={
	jwt_secret:'fixture',
	kv:{
		get:async(k,o)=>o?.type==='json'?JSON.parse(store.get(k)??'null'):store.get(k)??null,
		put:async(k,v)=>store.set(k,v),
		delete:async k=>store.delete(k),
		list:async({prefix})=>({keys:[...store.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name})),list_complete:true})
	},
	db:{prepare:()=>({bind:id=>({
		first:async()=>enabled&&id===3?{user_id:id,email:'qa@example.com'}:null,
		run:async()=>({meta:{changes:1,last_row_id:1}})
	})})}
}
store.set('auth-uid:3',JSON.stringify({tokens:['foo'],user:{userId:3}}))
const session=await jwt.generateToken({env},{userId:3,token:'foo',gen:1})
async function go(path,data,token=session,status=200){
	const headers={origin,authorization:token}
	const form=data instanceof URLSearchParams
	if(data&&!form) headers['Content-Type']='application/json'
	const req=new Request(origin+path,{method:data?'POST':'GET',body:form?data:JSON.stringify(data),headers})
	const r=await agentFetch(req,env,{waitUntil(){}})
	assert.equal(r.status,status,path)
	return r.headers.get('content-type')?.includes('json')?r.json():null
}
const msg={jsonrpc:'2.0',id:1,method:'tools/list'}
await go('/mcp',msg,'',401)
await go('/.well-known/oauth-protected-resource/mcp')
await go('/.well-known/oauth-authorization-server')
const redirect_uri='http://127.0.0.1:8989/callback'
const {client_id}=await go('/agent/register',{client_name:'codex',redirect_uris:[redirect_uri],
	token_endpoint_auth_method:'none',grant_types:['authorization_code','refresh_token']},'',201)
const code_verifier='z'.repeat(64),resource=origin+'/mcp'
const ticket=new URLSearchParams({client_id,redirect_uri,resource,response_type:'code',code_challenge_method:'S256',
	code_challenge:createHash('sha256').update(code_verifier).digest('base64url'),scope:'mail.test offline_access',state:'ok'}).toString()
await go('/agent/authorize?'+ticket,undefined,'',302)
assert.equal((await go('/api/agent/consent-info',{ticket},'')).code,401)
assert.equal((await go('/api/agent/consent-info',{ticket})).data.email,'qa@example.com')
let denied=await go('/api/agent/consent',{ticket,allow:false})
assert.equal(new URL(denied.data.redirectUri).searchParams.get('error'),'access_denied')
const {data}=await go('/api/agent/consent',{ticket,allow:true})
const code=new URL(data.redirectUri).searchParams.get('code')
const t=await go('/agent/token',new URLSearchParams({code,client_id,redirect_uri,resource,code_verifier,grant_type:'authorization_code'}))
assert.ok((await go('/mcp',msg,'Bearer '+t.access_token)).result.tools.length)
enabled=false
await go('/mcp',msg,'Bearer '+t.access_token,403)
enabled=true
const r=await go('/agent/token',new URLSearchParams({refresh_token:t.refresh_token,client_id,grant_type:'refresh_token'}))
assert.ok((await go('/mcp',msg,'Bearer '+r.access_token)).result.tools.length)
const g=await go('/api/agent/grants')
await go('/api/agent/revoke',{id:g.data[0].id})
await go('/mcp',msg,'Bearer '+r.access_token,401)
console.log('MCP OAuth passed')
