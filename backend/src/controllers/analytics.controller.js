
const User = require("../models/User");
const Department = require("../models/Department");
const Event = require("../models/Event");
const AuditLog = require("../models/AuditLog");

const DAY_MS = 24 * 60 * 60 * 1000;

const parseDateRange = (query) => {
  const endDate = query.endDate
    ? new Date(query.endDate)
    : new Date();

  const startDate = query.startDate
    ? new Date(query.startDate)
    : new Date(endDate.getTime() - 29 * DAY_MS);

  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime())
  ) {
    const error = new Error("Invalid date range.");
    error.status = 400;
    throw error;
  }

  // Include the complete end date.
  endDate.setUTCHours(23, 59, 59, 999);
  startDate.setUTCHours(0, 0, 0, 0);

  if (startDate > endDate) {
    const error = new Error(
      "Start date cannot be after end date."
    );
    error.status = 400;
    throw error;
  }

  const days =
    Math.floor((endDate - startDate) / DAY_MS) + 1;

  if (days > 366) {
    const error = new Error(
      "Date range cannot exceed 366 days."
    );
    error.status = 400;
    throw error;
  }

  return { startDate, endDate, days };
};

const buildDailyTrend = (startDate, days, rows) => {
  const values = new Map(
    rows.map((item) => [item._id, item.count])
  );

  return Array.from({ length: days }, (_, index) => {
    const date = new Date(
      startDate.getTime() + index * DAY_MS
    );

    const key = date.toISOString().slice(0, 10);

    return {
      date: key,
      count: values.get(key) || 0,
    };
  });
};

const getAnalytics = async (req, res, next) => {
  try {
    const { startDate, endDate, days } =
      parseDateRange(req.query);

    const dateFilter = {
      createdAt: {
        $gte: startDate,
        $lte: endDate,
      },
    };

    const [
      totalUsers,
      activeUsers,
      pendingUsers,
      suspendedUsers,
      totalStudents,
      totalStaff,
      totalDepartments,
      activeDepartments,
      totalEvents,
      publishedEvents,
      completedEvents,
      cancelledEvents,
      newUsers,
      newEvents,
      userRoleStats,
      eventStatusStats,
      eventCategoryStats,
      userTrendRows,
      eventTrendRows,
      auditActionStats,
      recentActivities,
    ] = await Promise.all([
      User.countDocuments(),

      User.countDocuments({
        accountStatus: "active",
      }),

      User.countDocuments({
        accountStatus: "pending",
      }),

      User.countDocuments({
        accountStatus: "suspended",
      }),

      User.countDocuments({
        roles: "student",
      }),

      User.countDocuments({
        roles: {
          $in: [
            "teacher",
            "staff",
            "principal",
            "department_head",
            "event_coordinator",
            "anti_ragging_council",
          ],
        },
      }),

      Department.countDocuments(),

      Department.countDocuments({
        status: "active",
      }),

      Event.countDocuments(),

      Event.countDocuments({
        status: "published",
      }),

      Event.countDocuments({
        status: "completed",
      }),

      Event.countDocuments({
        status: "cancelled",
      }),

      User.countDocuments(dateFilter),

      Event.countDocuments(dateFilter),

      User.aggregate([
        { $unwind: "$roles" },
        {
          $group: {
            _id: "$roles",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]),

      Event.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]),

      Event.aggregate([
        {
          $group: {
            _id: "$category",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ]),

      User.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$createdAt",
                timezone: "UTC",
              },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      Event.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$createdAt",
                timezone: "UTC",
              },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      AuditLog.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: "$action",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),

      AuditLog.find(dateFilter)
        .select(
          "actor.name actor.email actor.roles action resource resourceId description statusCode request.method request.path createdAt"
        )
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
    ]);

    const userGrowth = buildDailyTrend(
      startDate,
      days,
      userTrendRows
    );

    const eventGrowth = buildDailyTrend(
      startDate,
      days,
      eventTrendRows
    );

    return res.status(200).json({
      success: true,
      message: "Analytics retrieved successfully.",
      data: {
        filters: {
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString(),
          days,
        },

        overview: {
          totalUsers,
          activeUsers,
          pendingUsers,
          suspendedUsers,
          totalStudents,
          totalStaff,
          totalDepartments,
          activeDepartments,
          totalEvents,
          publishedEvents,
          completedEvents,
          cancelledEvents,
        },

        period: {
          newUsers,
          newEvents,
          totalAuditActivities:
            await AuditLog.countDocuments(dateFilter),
        },

        userRoleDistribution: userRoleStats.map((item) => ({
          role: item._id,
          count: item.count,
        })),

        eventStatusDistribution: eventStatusStats.map(
          (item) => ({
            status: item._id,
            count: item.count,
          })
        ),

        eventCategoryDistribution: eventCategoryStats.map(
          (item) => ({
            category: item._id,
            count: item.count,
          })
        ),

        userGrowth,
        eventGrowth,

        auditActionDistribution: auditActionStats.map(
          (item) => ({
            action: item._id || "Unknown",
            count: item.count,
          })
        ),

        recentActivities,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAnalytics,
};
