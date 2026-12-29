import { db, json, sandboxEnabled } from '../_shared/paypal.ts'
import { appOrigin, configured, connection, disconnect, finishSquare, isHosted, startConnection, verifyConnection } from '../_shared/providers.ts'
import { release } from '../_shared/hosted.ts'

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return json({})
  if (req.method !== 'POST') return json({}, 405)
  try {
    const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
    if (!token) return json({}, 401)
    const { data: { user } } = await db.auth.getUser(token)
    if (!user) return json({}, 401)
    const { data: profile } = await db.from('profiles').select('role').eq('id', user.id).single()
    if (profile?.role !== 'instructor') return json({}, 403)
    const { provider, action, consent, code, state } = await req.json().catch(() => ({}))
    if (!isHosted(provider)) return json({}, 400)
    if (!sandboxEnabled() || !configured(provider)) return json({ state: 'setup' })
    if (action === 'start') {
      if (consent !== true) return json({}, 400)
      // Changing accounts goes through Disconnect, which first closes any open checkout.
      const current = await connection(provider, { instructor: user.id })
      if (current?.verified_at) return json({ state: 'connected', account: current.account_id })
      return json({ state: 'pending', url: await startConnection(provider, user, appOrigin(req)) })
    }
    if (action === 'finish') {
      if (provider !== 'square' || typeof code !== 'string' || typeof state !== 'string' || !code || !state) return json({}, 400)
      const result = await finishSquare(user.id, code, state)
      if (result !== 'saved') return json({ state: result })
    }
    const row = await connection(provider, { instructor: user.id })
    if (action === 'disconnect') {
      if (!row) return json({ state: 'disconnected' })
      const { data: open, error } = await db.from('payments').select('*').eq('instructor_id', user.id).eq('provider', provider).in('status', ['created', 'pending'])
      if (error) throw error
      for (const payment of open) await release(payment)
      await disconnect(row)
      return json({ state: 'disconnected' })
    }
    if (action === 'status' || action === 'finish') {
      const result = await verifyConnection(row)
      return json({ state: result, account: result === 'disconnected' ? undefined : row?.account_id })
    }
    return json({}, 400)
  } catch (error) {
    console.error('payment-accounts', error instanceof Error ? error.message : 'failed')
    return json({ state: 'unavailable' })
  }
})
