const express = require("express");
const invoices = require("../services/invoices");
const { formatMoney, asyncHandler } = require("../util");

const router = express.Router();

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const all = await invoices.list();
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    let outstandingCents = 0;
    let paidThisMonthCents = 0;
    let overdueCount = 0;
    const counts = { draft: 0, sent: 0, viewed: 0, paid: 0, overdue: 0 };

    for (const inv of all) {
      counts[inv.status] = (counts[inv.status] || 0) + 1;

      if (inv.status === invoices.STATUS.PAID) {
        if (inv.paidAt && new Date(inv.paidAt) >= monthStart) {
          paidThisMonthCents += inv.totalCents;
        }
      } else {
        outstandingCents += inv.totalCents;
      }

      if (inv.status === invoices.STATUS.OVERDUE) overdueCount += 1;
    }

    res.json({
      summary: {
        outstanding: formatMoney(outstandingCents, "cad"),
        outstandingCents,
        paidThisMonth: formatMoney(paidThisMonthCents, "cad"),
        paidThisMonthCents,
        overdueCount,
        totalInvoices: all.length,
        counts,
      },
      recent: all.slice(0, 10),
    });
  })
);

module.exports = router;
