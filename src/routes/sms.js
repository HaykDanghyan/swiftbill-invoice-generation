const express = require("express");
const clients = require("../services/clients");
const invoices = require("../services/invoices");
const { normalizePhone, isValidEmail, formatMoney } = require("../util");

const router = express.Router();

function twiml(message) {
  const escaped = String(message)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escaped}</Message></Response>`;
}

// Parse the quick SMS syntax: "Name, email, phone, amount"
function parseSmsBody(body) {
  const hint = "Name, email@example.com, 4165551234, 1500";
  if (!body || typeof body !== "string") throw new Error(`Send: ${hint}`);

  const parts = body.split(",").map((p) => p.trim());
  if (parts.length !== 4) throw new Error(`Invalid format. Use: ${hint}`);

  const [name, email, phoneRaw, amountRaw] = parts;
  if (!name) throw new Error("Client name is missing.");
  if (!isValidEmail(email)) throw new Error(`Invalid email: "${email}"`);

  const phone = normalizePhone(phoneRaw);
  if (phone.replace(/\D/g, "").length < 10) {
    throw new Error(`Invalid phone: "${phoneRaw}"`);
  }

  const amount = Number(String(amountRaw).replace(/[$,]/g, ""));
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`Invalid amount: "${amountRaw}"`);
  }

  return { name, email, phone, amount };
}

async function handle(req, res) {
  res.set("Content-Type", "text/xml");
  const sender = normalizePhone(req.body.From);
  const isLiveSms = Boolean(req.body.MessageSid);
  console.log(`  SMS sender: ${sender || "?"} live=${isLiveSms}`);

  try {
    const { name, email, phone, amount } = parseSmsBody(req.body.Body);

    const client = await clients.findOrCreate({ name, email, phone });
    const draft = await invoices.createDraft({
      clientId: client.id,
      lineItems: [{ description: `Services — ${name}`, quantity: 1, unitAmount: amount }],
      dueInDays: 7,
    });

    const { link } = await invoices.send(draft.id, { channels: ["sms"] });

    const amountStr = formatMoney(draft.totalCents, draft.currency);
    const confirm = `Success! ${draft.number} for ${amountStr} sent to ${name} at ${phone}. Link: ${link}`;

    if (isLiveSms) return res.send(twiml(confirm));
    return res.send(twiml(confirm));
  } catch (err) {
    console.error("✗ SMS error:", err.message);
    return res.send(twiml(`Error: ${err.message}`));
  }
}

router.post("/sms-webhook", handle);
router.post("/sms", handle);

module.exports = router;
