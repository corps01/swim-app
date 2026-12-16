import { handlePayPalWebhook } from '../_shared/paypalWebhook.ts'

Deno.serve(handlePayPalWebhook)
