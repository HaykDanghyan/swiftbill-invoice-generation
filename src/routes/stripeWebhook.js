const express = require("express");
const stripe = require("../stripeClient");
const invoices = require("../services/invoices");

const router = express.Router();

// Stripe requires the raw body to verify the signature, so this route uses
// express.raw (configured in server.js before the JSON parser).
router.post("/", async (req, res) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const sig = req.headers["stripe-signature"];

  let event;
  try {
    if (secret && sig) {
      event = stripe.webhooks.constructEvent(req.body, sig, secret);
    } else {
      // Dev fallback: no signature verification (logs a warning once).
      event = JSON.parse(req.body.toString("utf8"));
      console.warn("⚠ Stripe webhook not verified (STRIPE_WEBHOOK_SECRET unset).");
    }
  } catch (err) {
    console.error("✗ Stripe webhook signature failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {
      case "invoice.paid":
      case "invoice.payment_succeeded": {
        const stripeInvoiceId = event.data.object.id;
        const updated = await invoices.markPaidByStripeId(stripeInvoiceId);
        if (updated) {
          console.log(`✓ Invoice ${updated.number} marked PAID via Stripe.`);
        }
        break;
      }
      default:
        // Ignore unhandled events.
        break;
    }
  } catch (err) {
    console.error("✗ Stripe webhook handler error:", err.message);
  }

  res.json({ received: true });
});

module.exports = router;
