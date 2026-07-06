const crypto = require("crypto");
const db = require("../db");
const stripe = require("../stripeClient");
const clients = require("./clients");
const notify = require("./notify");
const {
  normalizeCurrency,
  formatMoney,
  toCents,
  HttpError,
} = require("../util");

const STATUS = {
  DRAFT: "draft",
  SENT: "sent",
  VIEWED: "viewed",
  PAID: "paid",
  OVERDUE: "overdue",
};

const BUSINESS_NAME = process.env.BUSINESS_NAME || "SwiftBill";

// ── Totals ────────────────────────────────────────────────────────────────
function normalizeLineItems(lineItems) {
  if (!Array.isArray(lineItems) || lineItems.length === 0) {
    throw new HttpError(400, "At least one line item is required.");
  }
  return lineItems.map((li, i) => {
    const description = String(li.description || "").trim();
    const quantity = Number(li.quantity ?? 1);
    const unitAmount = Number(li.unitAmount ?? li.price ?? 0);
    if (!description) throw new HttpError(400, `Line item ${i + 1} needs a description.`);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new HttpError(400, `Line item ${i + 1} has an invalid quantity.`);
    }
    if (!Number.isFinite(unitAmount) || unitAmount < 0) {
      throw new HttpError(400, `Line item ${i + 1} has an invalid price.`);
    }
    return {
      description,
      quantity,
      unitAmount,
      amountCents: toCents(quantity * unitAmount),
    };
  });
}

function computeTotals(lineItems, { discount, taxRate } = {}) {
  const subtotalCents = lineItems.reduce((sum, li) => sum + li.amountCents, 0);

  let discountCents = 0;
  if (discount && discount.value) {
    if (discount.type === "percent") {
      discountCents = Math.round((subtotalCents * Number(discount.value)) / 100);
    } else {
      discountCents = toCents(discount.value);
    }
    discountCents = Math.max(0, Math.min(discountCents, subtotalCents));
  }

  const taxableCents = subtotalCents - discountCents;
  const rate = Number(taxRate) || 0;
  const taxCents = Math.round((taxableCents * rate) / 100);
  const totalCents = taxableCents + taxCents;

  return { subtotalCents, discountCents, taxCents, totalCents };
}

function computeStatus(inv) {
  if (inv.status === STATUS.PAID) return STATUS.PAID;
  if (inv.status === STATUS.DRAFT) return STATUS.DRAFT;
  if (
    (inv.status === STATUS.SENT || inv.status === STATUS.VIEWED) &&
    inv.dueDate &&
    new Date(inv.dueDate).getTime() < Date.now()
  ) {
    return STATUS.OVERDUE;
  }
  return inv.status;
}

function present(inv) {
  if (!inv) return null;
  const status = computeStatus(inv);
  return {
    ...inv,
    status,
    totals: {
      subtotal: formatMoney(inv.subtotalCents, inv.currency),
      discount: formatMoney(inv.discountCents, inv.currency),
      tax: formatMoney(inv.taxCents, inv.currency),
      total: formatMoney(inv.totalCents, inv.currency),
    },
  };
}

// ── Row mapping ─────────────────────────────────────────────────────────────
function rowToInvoice(row) {
  if (!row) return null;
  return {
    id: row.id,
    number: row.number,
    clientId: row.client_id,
    clientName: row.client_name,
    clientEmail: row.client_email || "",
    clientPhone: row.client_phone || "",
    currency: row.currency,
    lineItems: db.parseJson(row.line_items, []),
    taxRate: Number(row.tax_rate) || 0,
    discount: db.parseJson(row.discount, null),
    notes: row.notes || "",
    subtotalCents: row.subtotal_cents,
    discountCents: row.discount_cents,
    taxCents: row.tax_cents,
    totalCents: row.total_cents,
    status: row.status,
    stripeInvoiceId: row.stripe_invoice_id || null,
    hostedInvoiceUrl: row.hosted_invoice_url || null,
    dueDate: db.toIso(row.due_date),
    createdAt: db.toIso(row.created_at),
    updatedAt: db.toIso(row.updated_at),
    sentAt: db.toIso(row.sent_at),
    paidAt: db.toIso(row.paid_at),
    paymentMethod: row.payment_method || undefined,
    delivery: db.parseJson(row.delivery, []),
  };
}

// ── Queries ──────────────────────────────────────────────────────────────
async function getRaw(id) {
  const [rows] = await db.pool.query(
    `SELECT * FROM invoices WHERE id = ? LIMIT 1`,
    [id]
  );
  return rowToInvoice(rows[0]);
}

async function get(id) {
  return present(await getRaw(id));
}

async function list({ status, clientId, from, to, search } = {}) {
  const where = [];
  const params = [];
  if (clientId) {
    where.push("client_id = ?");
    params.push(clientId);
  }
  if (from) {
    where.push("created_at >= ?");
    params.push(new Date(from));
  }
  if (to) {
    where.push("created_at <= ?");
    params.push(new Date(to));
  }
  if (search) {
    where.push("(number LIKE ? OR client_name LIKE ?)");
    params.push(`%${search}%`, `%${search}%`);
  }

  const sql =
    `SELECT * FROM invoices` +
    (where.length ? ` WHERE ${where.join(" AND ")}` : "") +
    ` ORDER BY created_at DESC`;

  const [rows] = await db.pool.query(sql, params);
  let invoices = rows.map(rowToInvoice).map((inv) => ({
    ...inv,
    status: computeStatus(inv),
  }));

  // `overdue` is a derived status, so filter after computing it.
  if (status) invoices = invoices.filter((r) => r.status === status);

  return invoices.map(present);
}

// ── Create ──────────────────────────────────────────────────────────────
async function createDraft(input) {
  const {
    clientId,
    client: clientFields,
    lineItems,
    taxRate = 0,
    discount = null,
    notes = "",
    dueInDays = 7,
    currency,
  } = input;

  let client;
  if (clientId) {
    client = await clients.get(clientId);
    if (!client) throw new HttpError(404, "Client not found.");
  } else if (clientFields) {
    client = await clients.findOrCreate(clientFields);
  } else {
    throw new HttpError(400, "Provide clientId or client details.");
  }

  const items = normalizeLineItems(lineItems);
  const cur = normalizeCurrency(currency);
  const totals = computeTotals(items, { discount, taxRate });

  if (totals.totalCents <= 0) {
    throw new HttpError(400, "Invoice total must be greater than zero.");
  }

  const now = new Date();
  const dueDate = new Date(now.getTime() + dueInDays * 86400000);
  const number = await db.nextInvoiceNumber();

  const invoice = {
    id: crypto.randomUUID(),
    number,
    clientId: client.id,
    clientName: client.name,
    clientEmail: client.email,
    clientPhone: client.phone,
    currency: cur,
    lineItems: items,
    taxRate: Number(taxRate) || 0,
    discount: discount || null,
    notes: notes || "",
    subtotalCents: totals.subtotalCents,
    discountCents: totals.discountCents,
    taxCents: totals.taxCents,
    totalCents: totals.totalCents,
    status: STATUS.DRAFT,
    stripeInvoiceId: null,
    hostedInvoiceUrl: null,
    dueDate: dueDate.toISOString(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    sentAt: null,
    paidAt: null,
    delivery: [],
  };

  await db.pool.query(
    `INSERT INTO invoices
       (id, number, client_id, client_name, client_email, client_phone, currency,
        line_items, tax_rate, discount, notes, subtotal_cents, discount_cents,
        tax_cents, total_cents, status, stripe_invoice_id, hosted_invoice_url,
        due_date, created_at, updated_at, sent_at, paid_at, payment_method, delivery)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      invoice.id,
      invoice.number,
      invoice.clientId,
      invoice.clientName,
      invoice.clientEmail,
      invoice.clientPhone,
      invoice.currency,
      JSON.stringify(invoice.lineItems),
      invoice.taxRate,
      invoice.discount ? JSON.stringify(invoice.discount) : null,
      invoice.notes,
      invoice.subtotalCents,
      invoice.discountCents,
      invoice.taxCents,
      invoice.totalCents,
      invoice.status,
      null,
      null,
      dueDate,
      now,
      now,
      null,
      null,
      null,
      JSON.stringify(invoice.delivery),
    ]
  );

  return present(invoice);
}

// ── Stripe sync: build the real Stripe invoice for a draft ──────────────────
async function buildStripeInvoice(invoice) {
  const customerId = await clients.ensureStripeCustomer(invoice.clientId);

  for (const li of invoice.lineItems) {
    await stripe.invoiceItems.create({
      customer: customerId,
      amount: li.amountCents,
      currency: invoice.currency,
      description: `${li.description} (x${li.quantity})`,
    });
  }

  if (invoice.discountCents > 0) {
    await stripe.invoiceItems.create({
      customer: customerId,
      amount: -invoice.discountCents,
      currency: invoice.currency,
      description: "Discount",
    });
  }

  if (invoice.taxCents > 0) {
    await stripe.invoiceItems.create({
      customer: customerId,
      amount: invoice.taxCents,
      currency: invoice.currency,
      description: `Tax (${invoice.taxRate}%)`,
    });
  }

  const stripeInvoice = await stripe.invoices.create({
    customer: customerId,
    collection_method: "send_invoice",
    days_until_due: 7,
    currency: invoice.currency,
    auto_advance: false,
    pending_invoice_items_behavior: "include",
    description: invoice.notes || undefined,
    metadata: { swiftbill_id: invoice.id, number: invoice.number },
  });

  const finalized = await stripe.invoices.finalizeInvoice(stripeInvoice.id);

  if (finalized.amount_due === 0) {
    throw new HttpError(
      400,
      `Stripe total is $0 — confirm ${invoice.currency.toUpperCase()} is enabled in Stripe settings.`
    );
  }

  return finalized;
}

// ── Send (SMS + email + Stripe) ─────────────────────────────────────────────
async function send(id, { channels } = {}) {
  const invoice = await getRaw(id);
  if (!invoice) throw new HttpError(404, "Invoice not found.");

  const wanted = channels && channels.length
    ? channels
    : [invoice.clientPhone && "sms", invoice.clientEmail && "email"].filter(Boolean);

  if (wanted.length === 0) {
    throw new HttpError(400, "Client has no phone or email to send to.");
  }

  const finalized = await buildStripeInvoice(invoice);

  const link = finalized.hosted_invoice_url;
  const amount = formatMoney(invoice.totalCents, invoice.currency);
  const delivery = [];

  // Mark the Stripe invoice as sent. In LIVE mode this also emails the client;
  // in TEST mode Stripe sends no email (per Stripe docs), so we deliver the
  // email ourselves via Gmail below. Harmless in both modes.
  await stripe.invoices.sendInvoice(finalized.id).catch(() => {});

  // Email: send the invoice + Stripe pay link via Gmail SMTP. This actually
  // delivers in test mode and needs no domain.
  if (wanted.includes("email") && invoice.clientEmail) {
    try {
      const subject = `Invoice ${invoice.number} from ${BUSINESS_NAME} — ${amount}`;
      const html = renderEmailHtml(invoice, link, amount);
      await notify.sendEmail({ to: invoice.clientEmail, subject, html });
      delivery.push({
        channel: "email",
        ok: true,
        to: invoice.clientEmail,
        at: new Date().toISOString(),
      });
    } catch (err) {
      delivery.push({
        channel: "email",
        ok: false,
        error: err.message,
        at: new Date().toISOString(),
      });
    }
  }

  // SMS: Twilio payment-link text (only if Twilio is configured).
  if (wanted.includes("sms") && invoice.clientPhone) {
    try {
      const smsBody = `Hi ${invoice.clientName}, your invoice ${invoice.number} for ${amount} is ready. Pay securely here: ${link}`;
      const r = await notify.sendSms(invoice.clientPhone, smsBody);
      delivery.push({ channel: "sms", ok: true, to: r.to, at: new Date().toISOString() });
    } catch (err) {
      delivery.push({ channel: "sms", ok: false, error: err.message, at: new Date().toISOString() });
    }
  }

  const anyDelivered = delivery.some((d) => d.ok);
  if (!anyDelivered) {
    const reasons = delivery
      .map((d) => `${d.channel}: ${d.error || "skipped"}`)
      .join("; ");
    throw new HttpError(
      502,
      `Invoice finalized but could not be delivered to the client. ${reasons || "No email or phone on file, and no delivery channel is configured."}`
    );
  }

  const mergedDelivery = [...invoice.delivery, ...delivery];
  const now = new Date();
  await db.pool.query(
    `UPDATE invoices
       SET stripe_invoice_id = ?, hosted_invoice_url = ?, status = ?,
           sent_at = ?, updated_at = ?, delivery = ?
     WHERE id = ?`,
    [
      finalized.id,
      link,
      STATUS.SENT,
      now,
      now,
      JSON.stringify(mergedDelivery),
      id,
    ]
  );

  return { invoice: await get(id), link, delivery };
}

function renderEmailHtml(invoice, link, amount) {
  const rows = invoice.lineItems
    .map(
      (li) =>
        `<tr><td style="padding:6px 0">${li.description} (x${li.quantity})</td><td style="text-align:right">${formatMoney(li.amountCents, invoice.currency)}</td></tr>`
    )
    .join("");
  return `
  <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:auto;color:#1E3A5F">
    <h2 style="color:#1E3A5F">${BUSINESS_NAME}</h2>
    <p>Hi ${invoice.clientName}, here is your invoice <strong>${invoice.number}</strong>.</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0">${rows}
      <tr><td style="padding-top:10px">Subtotal</td><td style="text-align:right">${formatMoney(invoice.subtotalCents, invoice.currency)}</td></tr>
      ${invoice.discountCents ? `<tr><td>Discount</td><td style="text-align:right">-${formatMoney(invoice.discountCents, invoice.currency)}</td></tr>` : ""}
      ${invoice.taxCents ? `<tr><td>Tax (${invoice.taxRate}%)</td><td style="text-align:right">${formatMoney(invoice.taxCents, invoice.currency)}</td></tr>` : ""}
      <tr><td style="font-weight:bold;padding-top:10px">Total</td><td style="text-align:right;font-weight:bold">${amount}</td></tr>
    </table>
    <a href="${link}" style="display:inline-block;background:#2E86AB;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold">Pay Now</a>
    ${invoice.notes ? `<p style="margin-top:16px;color:#555">${invoice.notes}</p>` : ""}
    <p style="margin-top:24px;font-size:12px;color:#999">Powered by ${BUSINESS_NAME} · Secure payments by Stripe</p>
  </div>`;
}

// ── Status mutations ────────────────────────────────────────────────────────
async function markPaid(id, { method = "manual" } = {}) {
  const existing = await getRaw(id);
  if (!existing) throw new HttpError(404, "Invoice not found.");
  const now = new Date();
  await db.pool.query(
    `UPDATE invoices SET status = ?, paid_at = ?, payment_method = ?, updated_at = ?
     WHERE id = ?`,
    [STATUS.PAID, now, method, now, id]
  );
  return get(id);
}

// Driven by Stripe webhooks (paid / payment_succeeded).
async function markPaidByStripeId(stripeInvoiceId) {
  const [rows] = await db.pool.query(
    `SELECT * FROM invoices WHERE stripe_invoice_id = ? LIMIT 1`,
    [stripeInvoiceId]
  );
  if (!rows[0]) return null;
  const now = new Date();
  await db.pool.query(
    `UPDATE invoices SET status = ?, paid_at = ?, payment_method = ?, updated_at = ?
     WHERE stripe_invoice_id = ?`,
    [STATUS.PAID, now, "stripe", now, stripeInvoiceId]
  );
  return present(await getRaw(rows[0].id));
}

// ── Duplicate ───────────────────────────────────────────────────────────────
async function duplicate(id) {
  const src = await getRaw(id);
  if (!src) throw new HttpError(404, "Invoice not found.");
  return createDraft({
    clientId: src.clientId,
    lineItems: src.lineItems.map((li) => ({
      description: li.description,
      quantity: li.quantity,
      unitAmount: li.unitAmount,
    })),
    taxRate: src.taxRate,
    discount: src.discount,
    notes: src.notes,
    currency: src.currency,
  });
}

module.exports = {
  STATUS,
  list,
  get,
  getRaw,
  createDraft,
  send,
  markPaid,
  markPaidByStripeId,
  duplicate,
  computeTotals,
  normalizeLineItems,
  present,
};
