const crypto = require("crypto");
const db = require("../db");
const stripe = require("../stripeClient");
const {
  normalizePhone,
  isValidEmail,
  isValidPhone,
  HttpError,
} = require("../util");

function rowToClient(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email || "",
    phone: row.phone || "",
    address: row.address || "",
    taxNumber: row.tax_number || "",
    stripeCustomerId: row.stripe_customer_id || null,
    createdAt: db.toIso(row.created_at),
    updatedAt: db.toIso(row.updated_at),
  };
}

async function list({ search } = {}) {
  if (search) {
    const like = `%${String(search)}%`;
    const [rows] = await db.pool.query(
      `SELECT * FROM clients
       WHERE name LIKE ? OR email LIKE ? OR phone LIKE ?
       ORDER BY name ASC`,
      [like, like, like]
    );
    return rows.map(rowToClient);
  }
  const [rows] = await db.pool.query(`SELECT * FROM clients ORDER BY name ASC`);
  return rows.map(rowToClient);
}

async function get(id) {
  const [rows] = await db.pool.query(`SELECT * FROM clients WHERE id = ? LIMIT 1`, [
    id,
  ]);
  return rowToClient(rows[0]);
}

async function create({ name, email, phone, address, taxNumber }) {
  if (!name || !String(name).trim()) {
    throw new HttpError(400, "Client name is required.");
  }
  if (email && !isValidEmail(email)) {
    throw new HttpError(400, `Invalid email: "${email}"`);
  }
  if (phone && !isValidPhone(phone)) {
    throw new HttpError(400, `Invalid phone: "${phone}"`);
  }
  if (!email && !phone) {
    throw new HttpError(400, "Provide at least an email or phone.");
  }

  const now = new Date();
  const client = {
    id: crypto.randomUUID(),
    name: String(name).trim(),
    email: email ? String(email).trim() : "",
    phone: phone ? normalizePhone(phone) : "",
    address: address || "",
    taxNumber: taxNumber || "",
    stripeCustomerId: null,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  await db.pool.query(
    `INSERT INTO clients
       (id, name, email, phone, address, tax_number, stripe_customer_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      client.id,
      client.name,
      client.email,
      client.phone,
      client.address,
      client.taxNumber,
      null,
      now,
      now,
    ]
  );

  return client;
}

async function updateClient(id, patch) {
  const existing = await get(id);
  if (!existing) throw new HttpError(404, "Client not found.");

  if (patch.email && !isValidEmail(patch.email)) {
    throw new HttpError(400, `Invalid email: "${patch.email}"`);
  }
  if (patch.phone && !isValidPhone(patch.phone)) {
    throw new HttpError(400, `Invalid phone: "${patch.phone}"`);
  }

  const next = {
    name: patch.name !== undefined ? String(patch.name).trim() : existing.name,
    email:
      patch.email !== undefined ? String(patch.email).trim() : existing.email,
    phone:
      patch.phone !== undefined ? normalizePhone(patch.phone) : existing.phone,
    address: patch.address !== undefined ? patch.address : existing.address,
    taxNumber:
      patch.taxNumber !== undefined ? patch.taxNumber : existing.taxNumber,
  };
  const now = new Date();

  await db.pool.query(
    `UPDATE clients
       SET name = ?, email = ?, phone = ?, address = ?, tax_number = ?, updated_at = ?
     WHERE id = ?`,
    [next.name, next.email, next.phone, next.address, next.taxNumber, now, id]
  );

  return get(id);
}

// Find an existing client by email/phone or create one on the fly.
async function findOrCreate({ name, email, phone }) {
  const normEmail = email ? String(email).trim().toLowerCase() : "";
  const normPhone = phone ? normalizePhone(phone) : "";

  if (normEmail || normPhone) {
    const [rows] = await db.pool.query(
      `SELECT * FROM clients
       WHERE (? <> '' AND LOWER(email) = ?) OR (? <> '' AND phone = ?)
       LIMIT 1`,
      [normEmail, normEmail, normPhone, normPhone]
    );
    if (rows[0]) return rowToClient(rows[0]);
  }

  return create({ name, email, phone });
}

// Ensure the client has a Stripe customer, creating + caching the id.
async function ensureStripeCustomer(clientId) {
  const client = await get(clientId);
  if (!client) throw new HttpError(404, "Client not found.");
  if (client.stripeCustomerId) return client.stripeCustomerId;

  const customer = await stripe.customers.create({
    name: client.name,
    email: client.email || undefined,
    phone: client.phone || undefined,
  });

  await db.pool.query(
    `UPDATE clients SET stripe_customer_id = ? WHERE id = ?`,
    [customer.id, clientId]
  );

  return customer.id;
}

module.exports = {
  list,
  get,
  create,
  update: updateClient,
  findOrCreate,
  ensureStripeCustomer,
  rowToClient,
};
