const Role = require("../models/Role");
const Department = require("../models/Department");
const ComplaintCategory = require("../models/ComplaintCategory");

const SENSITIVE_COMPLAINT_CATEGORIES = ["ragging", "harassment"];

const getComplaintAccessScope = async (user) => {
  const userId = user?._id || user?.id;
  const roles = Array.isArray(user?.roles) ? user.roles : [];

  const activeRoles = await Role.find({
    name: { $in: roles },
    isActive: true,
  }).select("name permissions");

  const permissions = new Set(
    activeRoles.flatMap((role) => role.permissions || [])
  );

  const departmentIds = new Set();
  const categoryRecords = await ComplaintCategory.find({ isSensitive: true }).select("slug workflow").lean();
  const sensitiveCategories = [...new Set(categoryRecords.map((item) => item.slug).concat(["ragging", "harassment", "harassment_discrimination"]))];
  const canViewDepartment = permissions.has("complaints:department_oversight");

  if (user?.department) {
    departmentIds.add(user.department.toString());
  }

  if (userId && canViewDepartment) {
    const headedDepartments = await Department.find({ head: userId })
      .select("_id")
      .lean();

    for (const department of headedDepartments) {
      departmentIds.add(department._id.toString());
    }
  }

  return {
    canViewAll:
      permissions.has("*") || permissions.has("complaints:oversight"),
    canViewDepartment,
    canViewSensitive:
      permissions.has("complaints:sensitive_oversight"),
    canViewAntiRagging:
      permissions.has("complaints:anti_ragging") || permissions.has("*"),
    sensitiveCategories,
    canViewInternalRemarks:
      permissions.has("complaints:resolve") || permissions.has("*"),
    departmentIds: [...departmentIds],
  };
};

const sameId = (left, right) =>
  Boolean(left && right && left.toString() === right.toString());

const isInDepartmentScope = (scope, departmentId) =>
  Boolean(departmentId && (scope.departmentIds || []).some((id) => sameId(id, departmentId)));

const canAccessComplaint = (
  scope,
  complaint,
  userId,
  { allowSubmitter = true } = {}
) => {
  const sensitiveCategories = scope.sensitiveCategories || SENSITIVE_COMPLAINT_CATEGORIES;
  const canViewAntiRagging = Object.hasOwn(scope, "canViewAntiRagging") ? scope.canViewAntiRagging : Boolean(scope.canViewSensitive || scope.canViewAll);
  const isRagging = complaint.workflow === "anti_ragging" || complaint.category === "ragging";
  const isSensitive = Boolean(complaint.isConfidential || sensitiveCategories.includes(complaint.category));
  const departmentScoped = scope.canViewDepartment && !scope.canViewAll;
  const inDepartment = isInDepartmentScope(scope, complaint.department);
  if (allowSubmitter && sameId(complaint.submittedBy, userId) && (!departmentScoped || inDepartment)) return true;
  if (isRagging && !canViewAntiRagging) return false;
  if (isSensitive && !scope.canViewAll && !scope.canViewSensitive) return false;
  if (scope.canViewAll) return true;
  if (departmentScoped) return inDepartment;

  if (sameId(complaint.assignedTo, userId)) return true;

  if (
    scope.canViewDepartment && inDepartment
  ) {
    return true;
  }

  return Boolean(scope.canViewSensitive && isSensitive);
};

const buildComplaintVisibilityFilter = (scope, userId) => {
  const canViewAntiRagging = Object.hasOwn(scope, "canViewAntiRagging") ? scope.canViewAntiRagging : Boolean(scope.canViewSensitive || scope.canViewAll);
  if (scope.canViewAll) return canViewAntiRagging ? {} : { $or: [{ submittedBy: userId }, { $and: [{ workflow: { $ne: "anti_ragging" } }, { category: { $ne: "ragging" } }] }] };

  const departmentScoped = scope.canViewDepartment && !scope.canViewAll;
  const conditions = departmentScoped
    ? (scope.departmentIds.length ? [{ department: { $in: scope.departmentIds } }] : [{ _id: { $in: [] } }])
    : [{ submittedBy: userId }, { assignedTo: userId }];

  if (!departmentScoped && scope.canViewDepartment && scope.departmentIds.length > 0) {
    conditions.push({ department: { $in: scope.departmentIds } });
  }

  if (scope.canViewSensitive && !departmentScoped) {
    conditions.push({ category: { $in: scope.sensitiveCategories || SENSITIVE_COMPLAINT_CATEGORIES } });
  }

  const filter = { $or: conditions };
  const restrictions = [];
  if (!scope.canViewSensitive) restrictions.push({ $or: [{ submittedBy: userId }, { $and: [{ category: { $nin: scope.sensitiveCategories || SENSITIVE_COMPLAINT_CATEGORIES } }, { isConfidential: { $ne: true } }] }] });
  if (!canViewAntiRagging) restrictions.push({ $or: [{ submittedBy: userId }, { category: { $ne: "ragging" }, workflow: { $ne: "anti_ragging" } }] });
  if (restrictions.length) filter.$and = restrictions;
  return filter;
};

const buildEligibleAssigneeFilter = (scope) => {
  const filter = { roles: { $in: ["teacher", "staff", "principal", "department_head", "anti_ragging_council"] }, accountStatus: "active" };
  if (scope.canViewAll) return filter;
  if (scope.canViewDepartment && scope.departmentIds.length > 0) {
    filter.department = { $in: scope.departmentIds };
    filter.roles.$in = scope.canViewAntiRagging || scope.canViewSensitive
      ? ["anti_ragging_council"]
      : ["teacher", "staff", "department_head"];
    return filter;
  }
  if (scope.canViewAntiRagging || scope.canViewSensitive) {
    filter.roles.$in = ["anti_ragging_council"];
    return filter;
  }
  return { _id: { $in: [] } };
};

module.exports = {
  SENSITIVE_COMPLAINT_CATEGORIES,
  getComplaintAccessScope,
  canAccessComplaint,
  buildComplaintVisibilityFilter,
  buildEligibleAssigneeFilter,
  isInDepartmentScope,
};
