function normalizePhone(value) {
  if (!value) return "";
  const trimmed = String(value).trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) return `+${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  return digits ? `+${digits}` : "";
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ""));
}

function isValidPhone(phone) {
  return normalizePhone(phone).replace(/\D/g, "").length >= 10;
}

const SUPPORTED_CURRENCIES = new Set(["cad", "usd"]);

function normalizeCurrency(value) {
  const c = String(value || "cad").trim().toLowerCase();
  return SUPPORTED_CURRENCIES.has(c) ? c : "cad";
}

function formatMoney(cents, currency = "cad") {
  const amount = (Number(cents) || 0) / 100;
  try {
    return new Intl.NumberFormat("en-CA", {
      style: "currency",
      currency: String(currency).toUpperCase(),
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)} ${String(currency).toUpperCase()}`;
  }
}

function toCents(dollars) {
  return Math.round((Number(dollars) || 0) * 100);
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

module.exports = {
  normalizePhone,
  isValidEmail,
  isValidPhone,
  normalizeCurrency,
  formatMoney,
  toCents,
  HttpError,
  asyncHandler,
  SUPPORTED_CURRENCIES,
};
