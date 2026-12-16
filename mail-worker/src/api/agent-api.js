import app from '../hono/hono'
import result from '../model/result'

async function policy(c) {
	const actor = c.get('user')
	if (!actor || actor.email !== c.env.admin) return c.json(result.fail('Administrator required',403),403)
	const db = c.env.db
	const write = c.req.method === 'POST'
	const body = write ? await c.req.json() : {}
	const id = Number(write ? body.userId : c.req.query('userId'))
	if (!Number.isSafeInteger(id) || id < 1 ||
		!await db.prepare('SELECT 1 FROM user WHERE user_id=? AND is_del=0').bind(id).first()) {
		return c.json(result.fail('Unknown user',400),400)
	}
	if (write) {
		const { enabled, activeLimit, dailyLimit } = body
		if (typeof enabled !== 'boolean' || !Number.isInteger(activeLimit) || activeLimit < 1 ||
			activeLimit > 50 || !Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 100) {
			return c.json(result.fail('Invalid policy',400),400)
		}
		await db.prepare(`INSERT INTO agent_access(user_id,enabled,max_active,max_daily)
			VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled,
			max_active=excluded.max_active,max_daily=excluded.max_daily,
			generation=agent_access.generation + (agent_access.enabled != excluded.enabled)`)
			.bind(id,Number(enabled),activeLimit,dailyLimit).run()
	}
	const row = await db.prepare('SELECT enabled,max_active,max_daily FROM agent_access WHERE user_id=?').bind(id).first()
	return c.json(result.ok({enabled:row?.enabled === 1,activeLimit:row?.max_active ?? 10,dailyLimit:row?.max_daily ?? 20}))
}

app.get('/agent/policy', policy)
app.post('/agent/policy', policy)
