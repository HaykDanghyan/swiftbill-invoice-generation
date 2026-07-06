require("dotenv").config();

const express = require("express");
const os = require("os");
const { HttpError } = require("./src/util");
const db = require("./src/db");

const stripeWebhook = require("./src/routes/stripeWebhook");
const clientsRoutes = require("./src/routes/clients");
const invoicesRoutes = require("./src/routes/invoices");
const dashboardRoutes = require("./src/routes/dashboard");
const smsRoutes = require("./src/routes/sms");
const voiceRoutes = require("./src/routes/voice");

const app = express();
const PORT = process.env.PORT || 3500;

// Stripe webhook MUST receive the raw body for signature verification,
// so it is mounted before the JSON body parser.
app.use(
  "/webhooks/stripe",
  express.raw({ type: "application/json" }),
  stripeWebhook
);

// Permissive CORS so the Expo app (including web) can call the API.
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.use((req, _res, next) => {
  if (req.method !== "GET") {
    console.log(`→ ${req.method} ${req.path}`);
  }
  next();
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "SwiftBill API",
    port: PORT,
    endpoints: {
      clients: "/clients",
      invoices: "/invoices",
      dashboard: "/dashboard",
      voice: "/voice/parse",
      voiceText: "/voice/parse-text",
      sms: "/sms-webhook",
      stripeWebhook: "/webhooks/stripe",
    },
  });
});

app.use("/clients", clientsRoutes);
app.use("/invoices", invoicesRoutes);
app.use("/dashboard", dashboardRoutes);
app.use("/voice", voiceRoutes);
app.use("/", smsRoutes);

// 404
app.use((req, res) => {
  res.status(404).json({ error: `Not found: ${req.method} ${req.path}` });
});

// Central error handler
app.use((err, _req, res, _next) => {
  const status = err instanceof HttpError ? err.status : err.status || 500;
  if (status >= 500) console.error("✗", err);
  else console.error("✗", err.message);
  res.status(status).json({ error: err.message || "Internal error" });
});

db.init()
  .then(() => {
    app.listen(PORT, "0.0.0.0", () => {
      const lan = Object.values(os.networkInterfaces())
        .flat()
        .find((n) => n && n.family === "IPv4" && !n.internal);
      console.log("=".repeat(56));
      console.log(`  SwiftBill API running on http://localhost:${PORT}`);
      if (lan) console.log(`  On your phone use: http://${lan.address}:${PORT}`);
      console.log(`  REST:   /clients  /invoices  /dashboard  /voice/parse`);
      console.log(`  SMS:    POST /sms-webhook`);
      console.log(`  Stripe: POST /webhooks/stripe`);
      console.log(`  Health: GET  /health`);
      console.log("=".repeat(56));
    });
  })
  .catch((err) => {
    console.error("✗ Failed to initialize MySQL:", err.message);
    console.error(
      "  Check MYSQL_HOST/PORT/USER/PASSWORD/DATABASE in .env and that MySQL is running."
    );
    process.exit(1);
  });

module.exports = app;
