import {OAuthProvider, authorizationErrorRedirect} from '@cloudflare/workers-oauth-provider'
import { groups as allowedGroups, isRoot } from './root'
import jwtUtils from '../utils/jwt-utils'
import constant from '../const/constant'
import KvConst from '../const/kv-const'
import result from '../model/result'
import {authorizeUser, handleMcp} from './tools'

const reply = data => Response.json(data, {headers: {'Cache-Control':'no-store'}})
const deny = () => reply(result.fail('MCP access denied', 403))

// Only allow native clients using a local callback. No arbitrary website redirects.
function localCallback(uri) {
	try {
		const u = new URL(uri)
		return u.protocol === 'http:' && ['127.0.0.1','localhost','[::1]'].includes(u.hostname)
			&& !u.username && !u.password && !u.hash
	} catch { return false }
}

async function parse(provider, request) {
	const auth = await provider.parseAuthRequest(request)
	if (!localCallback(auth.redirectUri) || !auth.codeChallenge || auth.codeChallengeMethod !== 'S256'
		|| auth.scope.some(scope => !['mail.test','offline_access'].includes(scope))) throw Error('Invalid authorization')
	return auth
}

async function consent(request, env) {
	const url = new URL(request.url)
	const provider = env.OAUTH_PROVIDER
	if (url.pathname === '/agent/authorize' && request.method === 'GET') {
		await parse(provider, request)
		const target = new URL('/authorize-agent',url)
		target.searchParams.set('ticket',url.search.slice(1))
		return Response.redirect(target.href,302)
	}
	if (!url.pathname.startsWith('/api/agent/')) return new Response('Not found',{status:404})
	if (request.method === 'POST' && request.headers.get('Origin') !== url.origin) return deny()
	const jwt = await jwtUtils.verifyToken({env}, request.headers.get(constant.TOKEN_HEADER) || '')
	if (jwt?.gen !== constant.AUTH_GEN) return reply(result.fail('Login required',401))
	const id = String(jwt.userId)
	const session = await env.kv.get(KvConst.AUTH_INFO + id,{type:'json'})
	if (!session?.tokens?.includes(jwt.token) || String(session.user.userId) !== id)
		return reply(result.fail('Login required',401))
	if (url.pathname === '/api/agent/grants' && request.method === 'GET') {
		const grants = await provider.listUserGrants(id)
		return reply(result.ok(grants.items.map(g => ({id:g.id,clientName:g.metadata.clientName,groups:g.metadata.groups??['test'],createdAt:g.createdAt}))))
	}
	if (request.method !== 'POST') return deny()
	const body = await request.json()
	if (url.pathname === '/api/agent/revoke') {
		if (!/^[a-zA-Z0-9_-]+$/.test(body.id)) return deny()
		await provider.revokeGrant(body.id,id)
		return reply(result.ok(true))
	}
	const user = await authorizeUser(env, Number(id))
	if (!user || typeof body.ticket !== 'string' || body.ticket.length > 8192) return deny()
	// Revalidate the entire request on approval. Never trust client-provided user IDs.
	const auth = await parse(provider,new Request(url.origin+'/agent/authorize?'+body.ticket))
	const client = await provider.lookupClient(auth.clientId)
	const clientName = String(client.clientName || 'MCP client').slice(0,100)
	if (url.pathname === '/api/agent/consent-info')
		return reply(result.ok({clientName,redirectUri:auth.redirectUri,email:user.email,isRoot:isRoot(env,user)}))
	if (url.pathname !== '/api/agent/consent' || typeof body.allow !== 'boolean') return deny()
	if (!body.allow) return reply(result.ok({redirectUri:authorizationErrorRedirect(auth,'access_denied')}))
	const groups = body.groups === undefined ? ['test'] : body.groups
	if (!Array.isArray(groups) || !groups.length || groups.length>allowedGroups.length ||
		new Set(groups).size !== groups.length ||
		groups.some(g => !allowedGroups.includes(g) || (g !== 'test' && !isRoot(env,user)))) return deny()
	const {redirectTo} = await provider.completeAuthorization({
		request:auth,userId:id,metadata:{clientName,groups},props:{groups,userId:Number(id),generation:user.generation,lifecycle:true},scope:auth.scope,
		revokeExistingGrants:false
	})
	return reply(result.ok({redirectUri:redirectTo}))
}

export async function agentFetch(request,env,ctx) {
	const {pathname,origin} = new URL(request.url)
	if (!(pathname === '/mcp' || pathname.startsWith('/agent/') || (pathname.startsWith('/api/agent/') && pathname !== '/api/agent/policy')
		|| pathname.startsWith('/.well-known/oauth-'))) return null
	const incoming = request.headers.get('Origin')
	if (incoming && incoming !== origin) return new Response('Forbidden',{status:403})
	if (pathname === '/agent/register' && request.method === 'POST') {
		const ip = request.headers.get('CF-Connecting-IP') || 'unknown'
		const row = await env.db.prepare(`INSERT INTO agent_audit(user_id,ip,operation)
			SELECT 0,?,'register_client' WHERE
			(SELECT count(*) FROM agent_audit WHERE ip=? AND created>unixepoch()-60)<20`).bind(ip,ip).run()
		if (!row.meta.changes) return new Response('Too many registrations',{status:429})
	}
	const provider = new OAuthProvider({
		apiRoute:'/mcp',
		apiHandler:{async fetch(req,bindings,context) {
			const id = context.props.userId
			const user = await authorizeUser(bindings,id)
			if (!context.props.lifecycle) return new Response('Reauthorize for mailbox lifecycle access',{status:401})
			if (!user || user.generation !== context.props.generation) return new Response('Forbidden',{status:403})
			return handleMcp(req,bindings,id,context.props.groups ?? ['test'])
		}},
		defaultHandler:{async fetch(req,bindings) {
			try { return await consent(req,bindings) }
			catch { return new Response('Invalid OAuth request',{status:400}) }
		}},
		resourceMetadata:{resource:origin+'/mcp',resource_name:'Cloud Mail'},
		authorizeEndpoint:'/agent/authorize',tokenEndpoint:'/agent/token',
		clientRegistrationEndpoint:'/agent/register',clientIdMetadataDocumentEnabled:false,
		clientRegistrationCallback({clientMetadata}) {
			if (!clientMetadata.redirect_uris?.every(localCallback))
				return {code:'invalid_redirect_uri',description:'Only loopback redirects are accepted',status:400}
		},
		scopesSupported:['mail.test','offline_access'],
		allowTokenExchangeGrant:false,accessTokenTTL:1800,refreshTokenTTL:7776000,clientRegistrationTTL:7776000
	})
	return provider.fetch(request,{...env,OAUTH_KV:env.kv},ctx)
}
