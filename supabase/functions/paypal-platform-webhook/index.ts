import { handlePayPalWebhook } from '../_shared/paypalWebhook.ts'
import { sandboxEnabled } from '../_shared/paypal.ts'

Deno.serve(req => sandboxEnabled() ? handlePayPalWebhook(req, true) : new Response(null, {status:404}))
