import { handlePayPalWebhook } from '../_shared/paypalWebhook.ts'

Deno.serve(req => handlePayPalWebhook(req))
