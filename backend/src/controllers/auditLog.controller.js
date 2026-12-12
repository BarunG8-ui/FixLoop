
const AuditLog = require("../models/AuditLog");

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getAuditLogs = async (req, res, next) => {
  try {
    const page = Math.max(
      1,
      Number.parseInt(req.query.page, 10) || 1
    );

    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 20)
    );

    const search = String(req.query.search || "").trim();
    const action = String(req.query.action || "").trim();
    const resource = String(req.query.resource || "").trim();
    const from = req.query.from;
    const to = req.query.to;

    const filter = {};

    if (action) {
      filter.action = action.toUpperCase();
    }

    if (resource) {
      filter.resource = resource.toLowerCase();
    }

    if (from || to) {
      filter.createdAt = {};

      if (from) {
        const fromDate = new Date(from);

        if (Number.isNaN(fromDate.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid from date",
          });
        }

        filter.createdAt.$gte = fromDate;
      }

      if (to) {
        const toDate = new Date(to);

        if (Number.isNaN(toDate.getTime())) {
          return res.status(400).json({
            success: false,
            message: "Invalid to date",
          });
        }

        // Include the entire selected calendar day for YYYY-MM-DD input.
        if (/^\d{4}-\d{2}-\d{2}$/.test(to)) {
          toDate.setUTCHours(23, 59, 59, 999);
        }

        filter.createdAt.$lte = toDate;
      }
    }

    if (search) {
      const expression = new RegExp(escapeRegex(search), "i");

      filter.$or = [
        { "actor.name": expression },
        { "actor.email": expression },
        { action: expression },
        { resource: expression },
        { description: expression },
        { "request.path": expression },
        { "request.method": expression },
      ];
    }

    const skip = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      AuditLog.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: "Audit logs retrieved successfully",
      data: {
        logs,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
          hasNextPage: page * limit < total,
          hasPreviousPage: page > 1,
        },
      },
    });
  } catch (error) {
    console.error("[AUDIT] Retrieval error:", error);
    return next(error);
  }
};

module.exports = {
  getAuditLogs,
};
