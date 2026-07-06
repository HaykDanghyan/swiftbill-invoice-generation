// One-off migration: copies the legacy data/db.json store into MySQL.
// Usage: node scripts/migrate-json-to-mysql.js
require("dotenv").config();

const fs = require("fs");
const path = require("path");
const db = require("../src/db");

const DB_FILE = path.join(__dirname, "..", "data", "db.json");

function toDate(v) {
  return v ? new Date(v) : null;
}

async function main() {
  if (!fs.existsSync(DB_FILE)) {
    console.log("No data/db.json found — nothing to migrate.");
    return;
  }

  const raw = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  const clients = Object.values(raw.clients || {});
  const invoices = Object.values(raw.invoices || {});

  await db.init();

  let clientCount = 0;
  for (const c of clients) {
    await db.pool.query(
      `INSERT INTO clients
         (id, name, email, phone, address, tax_number, stripe_customer_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name)`,
      [
        c.id,
        c.name || "",
        c.email || "",
        c.phone || "",
        c.address || "",
        c.taxNumber || "",
        c.stripeCustomerId || null,
        toDate(c.createdAt) || new Date(),
        toDate(c.updatedAt) || new Date(),
      ]
    );
    clientCount++;
  }

  let invoiceCount = 0;
  let maxNumber = 0;
  for (const inv of invoices) {
    await db.pool.query(
      `INSERT INTO invoices
         (id, number, client_id, client_name, client_email, client_phone, currency,
          line_items, tax_rate, discount, notes, subtotal_cents, discount_cents,
          tax_cents, total_cents, status, stripe_invoice_id, hosted_invoice_url,
          due_date, created_at, updated_at, sent_at, paid_at, payment_method, delivery)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE number = VALUES(number)`,
      [
        inv.id,
        inv.number,
        inv.clientId,
        inv.clientName || "",
        inv.clientEmail || "",
        inv.clientPhone || "",
        inv.currency || "cad",
        JSON.stringify(inv.lineItems || []),
        Number(inv.taxRate) || 0,
        inv.discount ? JSON.stringify(inv.discount) : null,
        inv.notes || "",
        inv.subtotalCents || 0,
        inv.discountCents || 0,
        inv.taxCents || 0,
        inv.totalCents || 0,
        inv.status || "draft",
        inv.stripeInvoiceId || null,
        inv.hostedInvoiceUrl || null,
        toDate(inv.dueDate),
        toDate(inv.createdAt) || new Date(),
        toDate(inv.updatedAt) || new Date(),
        toDate(inv.sentAt),
        toDate(inv.paidAt),
        inv.paymentMethod || null,
        JSON.stringify(inv.delivery || []),
      ]
    );
    invoiceCount++;
    const m = parseInt(String(inv.number || "").replace(/\D/g, ""), 10);
    if (Number.isFinite(m)) maxNumber = Math.max(maxNumber, m);
  }

  // Seed the invoice counter so new numbers continue after the migrated ones.
  if (maxNumber > 0) {
    await db.pool.query(
      `INSERT INTO counters (name, value) VALUES ('invoice', ?)
       ON DUPLICATE KEY UPDATE value = GREATEST(value, VALUES(value))`,
      [maxNumber]
    );
  }

  console.log(`✓ Migrated ${clientCount} clients and ${invoiceCount} invoices.`);
  await db.pool.end();
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
