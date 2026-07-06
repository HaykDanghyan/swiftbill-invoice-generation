const express = require("express");
const clients = require("../services/clients");
const { asyncHandler, HttpError } = require("../util");

const router = express.Router();

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ clients: await clients.list({ search: req.query.search }) });
  })
);

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const client = await clients.create(req.body || {});
    res.status(201).json({ client });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const client = await clients.get(req.params.id);
    if (!client) throw new HttpError(404, "Client not found.");
    res.json({ client });
  })
);

router.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const client = await clients.update(req.params.id, req.body || {});
    res.json({ client });
  })
);

module.exports = router;
