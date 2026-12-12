const ComplaintCategory = require("../models/ComplaintCategory");
const ComplaintSlaPolicy = require("../models/ComplaintSlaPolicy");

const DEFAULT_CATEGORIES = [
  ["academic", "Academic issues"],
  ["examinations_results", "Examination and results"],
  ["admission", "Admission"],
  ["fee_refund", "Fee and refund"],
  ["scholarship", "Scholarship"],
  ["hostel_infrastructure", "Hostel and infrastructure"],
  ["faculty_staff", "Faculty and staff"],
  ["harassment", "Harassment (legacy)"],
  ["harassment_discrimination", "Harassment and discrimination"],
  ["ragging", "Anti-ragging complaint"],
  ["general_institutional", "General institutional grievance"],
  ["infrastructure", "Infrastructure (legacy)"],
  ["facilities", "Facilities (legacy)"],
  ["cleanliness", "Cleanliness (legacy)"],
  ["safety", "Safety (legacy)"],
  ["administrative", "Administrative (legacy)"],
  ["other", "Other (legacy)"],
];

async function ensureDefaultCategories() {
  await ComplaintCategory.bulkWrite(DEFAULT_CATEGORIES.map(([slug, label], sortOrder) => ({
    updateOne: {
      filter: { slug },
      update: { $setOnInsert: { slug, label, sortOrder, isActive: true, isSensitive: ["harassment", "harassment_discrimination", "ragging"].includes(slug), workflow: slug === "ragging" ? "anti_ragging" : "standard" } },
      upsert: true,
    },
  })), { ordered: false });
}

async function getSlaPolicy() {
  return ComplaintSlaPolicy.findOneAndUpdate(
    { key: "main" },
    { $setOnInsert: { key: "main" } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );
}

const dayKey = (date) => new Date(date).toISOString().slice(0, 10);
const isWorkingDay = (date, holidays) => {
  const day = date.getUTCDay();
  return day !== 0 && day !== 6 && !holidays.has(dayKey(date));
};

function addWorkingDays(from, days, holidayValues = []) {
  const date = new Date(from);
  const holidays = new Set(holidayValues.map(dayKey));
  const direction = days < 0 ? -1 : 1;
  let remaining = Math.abs(days);
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + direction);
    if (isWorkingDay(date, holidays)) remaining -= 1;
  }
  return date;
}

async function calculateComplaintDueAt(user) {
  const policy = await getSlaPolicy();
  if (!policy.enabled) return null;
  const roles = user?.roles || [];
  const workingDays = roles.some((role) => ["teacher", "staff"].includes(role))
    ? policy.staffWorkingDays
    : policy.studentWorkingDays;
  return addWorkingDays(new Date(), workingDays, policy.holidays);
}

module.exports = { DEFAULT_CATEGORIES, ensureDefaultCategories, getSlaPolicy, addWorkingDays, calculateComplaintDueAt };
