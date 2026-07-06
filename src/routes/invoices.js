const express = require("express");
const invoices = require("../services/invoices");
const { asyncHandler, HttpError } = require("../util");

const router = express.Router();

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { status, clientId, from, to, search } = req.query;
    res.json({
      invoices: await invoices.list({ status, clientId, from, to, search }),
    });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const invoice = await invoices.createDraft(req.body || {});
    res.status(201).json({ invoice });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const invoice = await invoices.get(req.params.id);
    if (!invoice) throw new HttpError(404, "Invoice not found.");
    res.json({ invoice });
  })
);

router.post(
  "/:id/send",
  asyncHandler(async (req, res) => {
    const result = await invoices.send(req.params.id, {
      channels: req.body && req.body.channels,
    });
    res.json(result);
  })
);

router.post(
  "/:id/mark-paid",
  asyncHandler(async (req, res) => {
    const invoice = await invoices.markPaid(req.params.id, {
      method: (req.body && req.body.method) || "manual",
    });
    res.json({ invoice });
  })
);

router.post(
  "/:id/duplicate",
  asyncHandler(async (req, res) => {
    const invoice = await invoices.duplicate(req.params.id);
    res.status(201).json({ invoice });
  })
);

module.exports = router;
