const test = require("node:test");
const assert = require("node:assert/strict");

const {
  canAccessComplaint,
  buildComplaintVisibilityFilter,
  buildEligibleAssigneeFilter,
  isInDepartmentScope,
} = require("../src/services/complaintAuthorization.service");
const { ROLE_PERMISSIONS, PERMISSIONS } = require("../src/config/permissions");

const ownId = "111111111111111111111111";
const assignedId = "222222222222222222222222";
const otherId = "333333333333333333333333";
const departmentId = "444444444444444444444444";

test("students can list and open only their own complaints", () => {
  const scope = {
    canViewAll: false,
    canViewDepartment: false,
    canViewSensitive: false,
    departmentIds: [],
  };
  const ownComplaint = { submittedBy: ownId, assignedTo: null };
  const otherComplaint = { submittedBy: otherId, assignedTo: null };

  assert.equal(canAccessComplaint(scope, ownComplaint, ownId), true);
  assert.equal(canAccessComplaint(scope, otherComplaint, ownId), false);
  const filter = buildComplaintVisibilityFilter(scope, ownId);
  assert.deepEqual(filter.$or, [{ submittedBy: ownId }, { assignedTo: ownId }]);
  assert.ok(filter.$and, "sensitive categories must be excluded from non-owner list visibility");
});

test("assigned staff can access assigned complaints but not unrelated complaints", () => {
  const scope = {
    canViewAll: false,
    canViewDepartment: false,
    canViewSensitive: false,
    departmentIds: [],
  };

  assert.equal(
    canAccessComplaint(scope, { submittedBy: otherId, assignedTo: assignedId }, assignedId),
    true
  );
  assert.equal(
    canAccessComplaint(scope, { submittedBy: otherId, assignedTo: null }, assignedId),
    false
  );
});

test("department oversight is limited to matching department complaints", () => {
  const scope = {
    canViewAll: false,
    canViewDepartment: true,
    canViewSensitive: false,
    departmentIds: [departmentId],
  };

  assert.equal(
    canAccessComplaint(scope, { department: departmentId }, otherId),
    true
  );
  assert.equal(
    canAccessComplaint(scope, { department: "555555555555555555555555" }, otherId),
    false
  );
  assert.deepEqual(buildComplaintVisibilityFilter(scope, ownId).$or, [
    { department: { $in: [departmentId] } },
  ]);
  assert.equal(canAccessComplaint(scope, { department: departmentId, assignedTo: otherId }, ownId, { allowSubmitter: false }), true);
  assert.equal(canAccessComplaint(scope, { department: "555555555555555555555555", assignedTo: ownId }, ownId, { allowSubmitter: false }), false);
});

test("Department Head scope blocks out-of-department access and reassignment targets", () => {
  const scope = { canViewAll: false, canViewDepartment: true, canViewSensitive: false, canViewAntiRagging: false, sensitiveCategories: ["ragging", "harassment"], departmentIds: [departmentId] };
  assert.equal(isInDepartmentScope(scope, departmentId), true);
  assert.equal(isInDepartmentScope(scope, "555555555555555555555555"), false);
  assert.equal(isInDepartmentScope(scope, null), false);
  assert.equal(canAccessComplaint(scope, { department: "555555555555555555555555", submittedBy: ownId }, ownId), false);
});

test("department scope remains bounded even when sensitive access is also present", () => {
  const scope = { canViewAll: false, canViewDepartment: true, canViewSensitive: true, canViewAntiRagging: true, sensitiveCategories: ["ragging", "harassment"], departmentIds: [departmentId] };
  const outsideSensitiveComplaint = { department: "555555555555555555555555", category: "ragging", workflow: "anti_ragging", submittedBy: otherId };
  assert.equal(canAccessComplaint(scope, outsideSensitiveComplaint, ownId), false);
  const filter = buildComplaintVisibilityFilter(scope, ownId);
  assert.deepEqual(filter.$or, [{ department: { $in: [departmentId] } }]);
  const assignees = buildEligibleAssigneeFilter(scope);
  assert.deepEqual(assignees.department, { $in: [departmentId] });
  assert.deepEqual(assignees.roles.$in, ["anti_ragging_council"]);
});

test("explicit global and sensitive oversight follow their configured scopes", () => {
  const globalScope = {
    canViewAll: true,
    canViewDepartment: false,
    canViewSensitive: false,
    departmentIds: [],
  };
  const sensitiveScope = {
    canViewAll: false,
    canViewDepartment: false,
    canViewSensitive: true,
    departmentIds: [],
  };

  assert.deepEqual(buildComplaintVisibilityFilter(globalScope, ownId), {});
  assert.equal(canAccessComplaint(globalScope, { submittedBy: otherId }, ownId), true);
  assert.equal(canAccessComplaint(sensitiveScope, { category: "ragging" }, ownId), true);
  assert.equal(canAccessComplaint(sensitiveScope, { category: "academic" }, ownId), false);
});

test("complaint submitter ownership alone does not authorize mutations", () => {
  const scope = {
    canViewAll: false,
    canViewDepartment: false,
    canViewSensitive: false,
    departmentIds: [],
  };

  assert.equal(
    canAccessComplaint(
      scope,
      { submittedBy: ownId, assignedTo: null },
      ownId,
      { allowSubmitter: false }
    ),
    false
  );
});

test("anti-ragging records stay hidden from assigned staff and ordinary department oversight", () => {
  const studentScope = { canViewAll: false, canViewDepartment: false, canViewSensitive: false, canViewAntiRagging: false, sensitiveCategories: ["ragging"], departmentIds: [] };
  const councilScope = { canViewAll: false, canViewDepartment: false, canViewSensitive: true, canViewAntiRagging: true, sensitiveCategories: ["ragging"], departmentIds: [] };
  const caseRecord = { category: "ragging", workflow: "anti_ragging", submittedBy: otherId, assignedTo: assignedId };
  assert.equal(canAccessComplaint(studentScope, caseRecord, assignedId), false);
  assert.equal(canAccessComplaint(studentScope, caseRecord, otherId), true);
  assert.equal(canAccessComplaint(councilScope, caseRecord, assignedId), true);
  assert.ok(buildComplaintVisibilityFilter(studentScope, assignedId).$and);
});

test("default complaint oversight is explicit and role-scoped", () => {
  assert.ok(ROLE_PERMISSIONS.student.includes(PERMISSIONS.COMPLAINTS_READ));
  assert.ok(ROLE_PERMISSIONS.admin.includes("*"));
  assert.ok(ROLE_PERMISSIONS.principal.includes(PERMISSIONS.COMPLAINTS_OVERSIGHT));
  assert.ok(ROLE_PERMISSIONS.principal.includes(PERMISSIONS.COMPLAINTS_CONFIGURE));
  assert.ok(ROLE_PERMISSIONS.department_head.includes(PERMISSIONS.COMPLAINTS_ANALYTICS));
  assert.ok(ROLE_PERMISSIONS.department_head.includes(PERMISSIONS.COMPLAINTS_ASSIGN));
  assert.ok(ROLE_PERMISSIONS.department_head.includes(PERMISSIONS.COMPLAINTS_RESOLVE));
  assert.ok(
    ROLE_PERMISSIONS.department_head.includes(
      PERMISSIONS.COMPLAINTS_DEPARTMENT_OVERSIGHT
    )
  );
  assert.ok(
    ROLE_PERMISSIONS.anti_ragging_council.includes(
      PERMISSIONS.COMPLAINTS_SENSITIVE_OVERSIGHT
    )
  );
  assert.ok(ROLE_PERMISSIONS.anti_ragging_council.includes(PERMISSIONS.COMPLAINTS_ANTI_RAGGING));
  assert.equal(ROLE_PERMISSIONS.student.includes(PERMISSIONS.COMPLAINTS_ANTI_RAGGING), false);

  for (const role of ["teacher", "staff", "student"]) {
    assert.equal(
      ROLE_PERMISSIONS[role].includes(PERMISSIONS.COMPLAINTS_OVERSIGHT),
      false
    );
    assert.equal(
      ROLE_PERMISSIONS[role].includes(
        PERMISSIONS.COMPLAINTS_DEPARTMENT_OVERSIGHT
      ),
      false
    );
    assert.equal(ROLE_PERMISSIONS[role].includes(PERMISSIONS.COMPLAINTS_ASSIGN), false);
    assert.equal(ROLE_PERMISSIONS[role].includes(PERMISSIONS.COMPLAINTS_RESOLVE), false);
  }
  assert.ok(ROLE_PERMISSIONS.principal.includes(PERMISSIONS.COMPLAINTS_OVERSIGHT));
  assert.ok(ROLE_PERMISSIONS.principal.includes(PERMISSIONS.COMPLAINTS_ASSIGN));
  assert.ok(ROLE_PERMISSIONS.principal.includes(PERMISSIONS.COMPLAINTS_RESOLVE));
  assert.ok(ROLE_PERMISSIONS.admin.includes("*"));
  const institutionalComplaint = { department: "555555555555555555555555", submittedBy: otherId };
  assert.equal(canAccessComplaint({ canViewAll: true, canViewDepartment: false, canViewSensitive: false, departmentIds: [] }, institutionalComplaint, ownId), true);
});

test("eligible staff lookup is scoped to authorized departments or sensitive officers", () => {
  const departmentFilter = buildEligibleAssigneeFilter({ canViewAll: false, canViewSensitive: false, canViewAntiRagging: false, canViewDepartment: true, departmentIds: [departmentId] });
  assert.deepEqual(departmentFilter.department, { $in: [departmentId] });
  assert.deepEqual(departmentFilter.roles.$in, ["teacher", "staff", "department_head"]);
  const restrictedFilter = buildEligibleAssigneeFilter({ canViewAll: false, canViewSensitive: false, canViewAntiRagging: false, canViewDepartment: false, departmentIds: [] });
  assert.deepEqual(restrictedFilter._id.$in, []);
  const sensitiveFilter = buildEligibleAssigneeFilter({ canViewAll: false, canViewSensitive: true, canViewAntiRagging: true, canViewDepartment: false, departmentIds: [] });
  assert.deepEqual(sensitiveFilter.roles.$in, ["anti_ragging_council"]);
});
