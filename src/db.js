const mysql = require("mysql2/promise");

const config = {
  host: process.env.MYSQL_HOST || "127.0.0.1",
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || "root",
  password: process.env.MYSQL_PASSWORD || "",
  database: process.env.MYSQL_DATABASE || "swiftbill",
  socketPath: process.env.MYSQL_SOCKET || "",
};

// Use a Unix socket when MYSQL_SOCKET is set (common on macOS local MySQL).
function connectionOptions(includeDatabase = false) {
  const opts = {
    user: config.user,
    password: config.password,
    timezone: "Z",
    charset: "utf8mb4",
    supportBigNumbers: true,
  };
  if (config.socketPath) {
    opts.socketPath = config.socketPath;
  } else {
    opts.host = config.host;
    opts.port = config.port;
  }
  if (includeDatabase) opts.database = config.database;
  return opts;
}

// Connection pool. timezone 'Z' keeps DATETIME round-trips in UTC so the ISO
// strings the app uses stay consistent.
const pool = mysql.createPool({
  ...connectionOptions(true),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

const CREATE_CLIENTS = `
CREATE TABLE IF NOT EXISTS clients (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL DEFAULT '',
  phone VARCHAR(32) NOT NULL DEFAULT '',
  address VARCHAR(512) NOT NULL DEFAULT '',
  tax_number VARCHAR(64) NOT NULL DEFAULT '',
  stripe_customer_id VARCHAR(64) NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  INDEX idx_clients_email (email),
  INDEX idx_clients_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

const CREATE_INVOICES = `
CREATE TABLE IF NOT EXISTS invoices (
  id CHAR(36) PRIMARY KEY,
  number VARCHAR(32) NOT NULL,
  client_id CHAR(36) NOT NULL,
  client_name VARCHAR(255) NOT NULL,
  client_email VARCHAR(255) NOT NULL DEFAULT '',
  client_phone VARCHAR(32) NOT NULL DEFAULT '',
  currency VARCHAR(8) NOT NULL DEFAULT 'cad',
  line_items JSON NOT NULL,
  tax_rate DECIMAL(6,3) NOT NULL DEFAULT 0,
  discount JSON NULL,
  notes TEXT NULL,
  subtotal_cents INT NOT NULL DEFAULT 0,
  discount_cents INT NOT NULL DEFAULT 0,
  tax_cents INT NOT NULL DEFAULT 0,
  total_cents INT NOT NULL DEFAULT 0,
  status VARCHAR(16) NOT NULL DEFAULT 'draft',
  stripe_invoice_id VARCHAR(64) NULL,
  hosted_invoice_url TEXT NULL,
  due_date DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  sent_at DATETIME(3) NULL,
  paid_at DATETIME(3) NULL,
  payment_method VARCHAR(32) NULL,
  delivery JSON NOT NULL,
  INDEX idx_invoices_client (client_id),
  INDEX idx_invoices_status (status),
  INDEX idx_invoices_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

const CREATE_COUNTERS = `
CREATE TABLE IF NOT EXISTS counters (
  name VARCHAR(32) PRIMARY KEY,
  value INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

// Creates the database (if missing) and all tables. Safe to run on every boot.
async function init() {
  const admin = await mysql.createConnection(connectionOptions(false));
  await admin.query(
    `CREATE DATABASE IF NOT EXISTS \`${config.database}\` CHARACTER SET utf8mb4`
  );
  await admin.end();

  await pool.query(CREATE_CLIENTS);
  await pool.query(CREATE_INVOICES);
  await pool.query(CREATE_COUNTERS);
  const where = config.socketPath
    ? `${config.database} via ${config.socketPath}`
    : `${config.database} @ ${config.host}:${config.port}`;
  console.log(`✓ MySQL ready (${where})`);
}

// ── Helpers ────────────────────────────────────────────────────────────────
function toIso(value) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

// MySQL DATETIME wants a Date object (the pool formats it as UTC).
function toDate(value) {
  if (!value) return null;
  return value instanceof Date ? value : new Date(value);
}

// JSON columns come back already parsed; tolerate strings just in case.
function parseJson(value, fallback) {
  if (value == null) return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

// Atomic invoice counter using the LAST_INSERT_ID upsert trick.
async function nextInvoiceNumber() {
  const [result] = await pool.query(
    `INSERT INTO counters (name, value) VALUES ('invoice', LAST_INSERT_ID(1))
     ON DUPLICATE KEY UPDATE value = LAST_INSERT_ID(value + 1)`
  );
  const n = result.insertId;
  return `INV-${String(n).padStart(4, "0")}`;
}

module.exports = {
  pool,
  init,
  nextInvoiceNumber,
  toIso,
  toDate,
  parseJson,
  config,
};
