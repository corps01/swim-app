import { sandboxEnabled } from '../_shared/paypal.ts'
import { handlePayPalWebhook } from '../_shared/paypalWebhook.ts'

Deno.serve((req: Request) => {
  if (!sandboxEnabled()) return new Response(null, { status: 404 })
  if (req.method === 'GET') return Response.json({ listener: 'paypal-sandbox-webhook' })
  return handlePayPalWebhook(req)
})
