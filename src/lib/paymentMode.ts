/**
 * While true, the app only takes PayPal, Stripe and Square test payments. Families never see an instructor's own
 * payment links, because those move real money. Setting this to false does not enable live payments.
 * See docs/DECISIONS.md, 2026-12-28.
 */
export const PAYMENTS_DEMO: boolean = true
