/**
 * Stripe is explicitly optional for initial Phase −1 shipping (see
 * .env.example) — this module degrades to "not configured" rather than
 * requiring keys to exist. Wire up STRIPE_SECRET_KEY and
 * STRIPE_PRICE_ID_PAID_TIER when ready to actually take payment; until
 * then the UI shows an honest "billing coming soon" state instead of a
 * broken button.
 */

export function isBillingConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID_PAID_TIER);
}

/**
 * Returns a Stripe Checkout URL for the paid tier, or null if billing
 * isn't configured yet. Uses Stripe's REST API directly via fetch rather
 * than pulling in the stripe SDK as a dependency for one call — keeps the
 * footprint small while this stays optional.
 */
export async function createCheckoutUrl(email: string): Promise<string | null> {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const priceId = process.env.STRIPE_PRICE_ID_PAID_TIER;
  if (!secretKey || !priceId) return null;

  const origin = process.env.APP_ORIGIN || "http://localhost:3000";

  const body = new URLSearchParams({
    mode: "subscription",
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": "1",
    customer_email: email,
    success_url: `${origin}/?upgraded=1`,
    cancel_url: `${origin}/?upgrade_cancelled=1`,
  });

  try {
    const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { url?: string };
    return json.url ?? null;
  } catch {
    return null;
  }
}
