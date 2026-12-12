
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  Eye,
  Filter,
  MessageSquare,
  RefreshCw,
  Search,
  X,
  XCircle,
} from "lucide-react";

import AdminSidebar from "../../components/admin/AdminSidebar";
import { useAuth } from "../../context/AuthContext";
import { connectSocket } from "../../services/socket";

import {
  getComplaints,
  getComplaintById,
  updateComplaintStatus,
  resolveComplaint,
  rejectComplaint,
  assignComplaint,
  getComplaintAssignees,
  addComplaintRemark,
  reopenComplaint,
  requestComplaintClarification,
  closeComplaint,
  getComplaintCategories,
  createComplaintCategory,
  updateComplaintCategory,
  getComplaintConfiguration,
  updateComplaintConfiguration,
  getComplaintAnalytics,
} from "../../services/complaintService";

import "./ComplaintsManagement.css";
import { GRIEVANCE_TERMINOLOGY } from "../../terminology";

// ==========================================
// OPTIONS
// ==========================================

const STATUS_OPTIONS = [
  "submitted",
  "under_review",
  "assigned",
  "in_progress",
  "awaiting_clarification",
  "resolved",
  "rejected",
  "closed",
];

const CATEGORY_OPTIONS = [
  "academic",
  "infrastructure",
  "ragging",
  "harassment",
  "facilities",
  "cleanliness",
  "safety",
  "administrative",
  "other",
];

const PRIORITY_OPTIONS = ["low", "medium", "high", "urgent"];

// ==========================================
// HELPERS
// ==========================================

const label = (value = "") =>
  String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const getPersonName = (person) => {
  if (!person) return "Not assigned";

  if (typeof person === "string") return person;

  return (
    [person.firstName, person.lastName].filter(Boolean).join(" ") ||
    person.name ||
    person.email ||
    "Unknown user"
  );
};

const getComplaintList = (response) => {
  return (
    response?.data?.complaints ||
    response?.complaints ||
    response?.data?.items ||
    []
  );
};

// ==========================================
// COMPLAINTS MANAGEMENT
// ==========================================

function ComplaintsManagement() {
  const { logout, hasPermission, token } = useAuth();

  const canAssign = hasPermission("complaints:assign");
  const canResolve = hasPermission("complaints:resolve");
  const canConfigure = hasPermission("complaints:configure");
  const canViewAnalytics = hasPermission("complaints:analytics");
  const handledRealtimeEvents = useRef(new Set());

  // ----------------------------------------
  // STATE
  // ----------------------------------------

  const [complaints, setComplaints] = useState([]);

  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
  });

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [priority, setPriority] = useState("");
  const [workflow, setWorkflow] = useState("");
  const [categoryRecords, setCategoryRecords] = useState([]);
  const [slaPolicy, setSlaPolicy] = useState(null);
  const [holidayInput, setHolidayInput] = useState("");
  const [categoryDraft, setCategoryDraft] = useState({ slug: "", label: "", isSensitive: false });
  const [analytics, setAnalytics] = useState(null);
  const [configMessage, setConfigMessage] = useState("");

  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");

  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const [resolution, setResolution] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [statusDescription, setStatusDescription] = useState("");
  const [newStatus, setNewStatus] = useState("under_review");
  const [assignees, setAssignees] = useState([]);
  const [assigneeId, setAssigneeId] = useState("");
  const [assignmentDepartmentId, setAssignmentDepartmentId] = useState("");
  const [internalRemark, setInternalRemark] = useState("");
  const [reopenReason, setReopenReason] = useState("");

  // Real-time notification state
  const [realtimeNotice, setRealtimeNotice] = useState("");

  // ----------------------------------------
  // LOAD COMPLAINTS
  // ----------------------------------------

  const loadComplaints = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await getComplaints({
        page,
        limit: 10,
        search: search.trim(),
        status,
        category,
        priority,
        workflow,
      });

      if (response?.success === false) {
        throw new Error(
          response.message || "Unable to load complaints."
        );
      }

      const items = getComplaintList(response);

      setComplaints(items);

      const pageData =
        response?.data?.pagination ||
        response?.pagination ||
        {};

      setPagination({
        page: Number(pageData.page) || page,
        totalPages: Math.max(
          1,
          Number(pageData.totalPages) || 1
        ),
        total: Number(pageData.total) || items.length,
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load complaints."
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, status, category, priority, workflow]);

  useEffect(() => {
    getComplaintCategories(canConfigure).then(result => setCategoryRecords(result?.data?.categories || [])).catch(() => {});
    if (canConfigure) getComplaintConfiguration().then(result => { const policy = result?.data?.policy || null; setSlaPolicy(policy); setHolidayInput((policy?.holidays || []).map(value => new Date(value).toISOString().slice(0, 10)).join("\n")); }).catch(() => {});
    if (canViewAnalytics) getComplaintAnalytics().then(result => setAnalytics(result?.data || null)).catch(() => {});
  }, [canConfigure, canViewAnalytics]);

  useEffect(() => {
    loadComplaints();
  }, [loadComplaints]);

  // ========================================
  // REAL-TIME SOCKET.IO EVENTS
  // ========================================

  useEffect(() => {
    if (!token) return;

    const socket = connectSocket(token);

    if (!socket) return;

    let active = true;

    const refreshComplaintData = async (payload, message) => {
      if (!active) return;
      if (payload?.eventId && handledRealtimeEvents.current.has(payload.eventId)) return;
      if (payload?.eventId) {
        handledRealtimeEvents.current.add(payload.eventId);
        if (handledRealtimeEvents.current.size > 500) handledRealtimeEvents.current.clear();
      }

      setRealtimeNotice(message);

      // Refresh complaint table and statistics.
      await loadComplaints();
      if (canViewAnalytics) {
        const analyticsResult = await getComplaintAnalytics().catch(() => null);
        if (analyticsResult?.data) setAnalytics(analyticsResult.data);
      }

      // Refresh modal when the selected complaint changes.
      const selectedId = selectedComplaint?._id?.toString();
      const eventId = payload?.complaintId?.toString();

      if (selectedId && eventId && selectedId === eventId) {
        try {
          const response = await getComplaintById(selectedId);

          const updatedComplaint =
            response?.data?.complaint ||
            response?.complaint ||
            response?.data;

          if (active && updatedComplaint) {
            setSelectedComplaint(updatedComplaint);
            setNewStatus(
              updatedComplaint.status || "under_review"
            );
            setResolution(updatedComplaint.resolution || "");
            setRejectionReason(
              updatedComplaint.rejectionReason || ""
            );
          }
        } catch (err) {
          console.error(
            "[REALTIME] Unable to refresh complaint:",
            err.message
          );
        }
      }
    };

    const handleAssigned = (payload) => {
      refreshComplaintData(
        payload,
        `Complaint ${payload?.complaintNumber || ""} assigned.`
      );
    };

    const handleCreated = (payload) => {
      refreshComplaintData(payload, `New complaint ${payload?.complaintNumber || ""} submitted.`);
    };

    const handleUpdated = (payload) => {
      refreshComplaintData(
        payload,
        `Complaint ${payload?.complaintNumber || ""} updated.`
      );
    };

    const handleStatusChanged = (payload) => {
      refreshComplaintData(
        payload,
        `Complaint ${payload?.complaintNumber || ""} status changed to ${payload?.status || "updated"}.`
      );
    };

    const handleEscalated = (payload) => {
      refreshComplaintData(payload, `Complaint ${payload?.complaintNumber || ""} escalated after its SLA deadline.`);
    };

    socket.on("complaint:assigned", handleAssigned);
    socket.on("complaint:created", handleCreated);
    socket.on("complaint:updated", handleUpdated);
    socket.on("complaint:status_changed", handleStatusChanged);
    socket.on("complaint:escalated", handleEscalated);

    console.log("[REALTIME] Complaint event listeners registered");

    return () => {
      active = false;

      socket.off("complaint:assigned", handleAssigned);
      socket.off("complaint:created", handleCreated);
      socket.off("complaint:updated", handleUpdated);
      socket.off("complaint:status_changed", handleStatusChanged);
      socket.off("complaint:escalated", handleEscalated);

      console.log("[REALTIME] Complaint event listeners removed");
    };
  }, [token, loadComplaints, selectedComplaint, canViewAnalytics]);

  // ----------------------------------------
  // LOGOUT
  // ----------------------------------------

  const handleLogout = async () => {
    await logout();
  };

  // ----------------------------------------
  // OPEN COMPLAINT DETAILS
  // ----------------------------------------

  const openComplaint = async (complaint) => {
    try {
      setActionError("");
      setActionLoading(true);

      const response = await getComplaintById(
        complaint._id || complaint.id
      );

      const details =
        response?.data?.complaint ||
        response?.complaint ||
        response?.data ||
        complaint;

      setSelectedComplaint(details);

      setNewStatus(details.status || "under_review");
      setResolution(details.resolution || "");
      setRejectionReason(details.rejectionReason || "");
      setStatusDescription("");
    } catch (err) {
      setActionError(
        err.response?.data?.message ||
          err.message ||
          "Unable to retrieve complaint details."
      );
    } finally {
      setActionLoading(false);
    }
  };

  // ----------------------------------------
  // REFRESH SELECTED COMPLAINT
  // ----------------------------------------

  const refreshSelectedComplaint = async () => {
    await loadComplaints();

    if (selectedComplaint?._id) {
      const response = await getComplaintById(
        selectedComplaint._id
      );

      setSelectedComplaint(
        response?.data?.complaint ||
          response?.complaint ||
          response?.data ||
          selectedComplaint
      );
    }
  };

  // ----------------------------------------
  // UPDATE COMPLAINT STATUS
  // ----------------------------------------

  const handleStatusUpdate = async () => {
    if (!selectedComplaint || !canResolve) return;

    try {
      setActionLoading(true);
      setActionError("");

      await updateComplaintStatus(
        selectedComplaint._id,
        newStatus,
        statusDescription
      );

      await refreshSelectedComplaint();

      setStatusDescription("");
    } catch (err) {
      setActionError(
        err.response?.data?.message ||
          err.message ||
          "Unable to update complaint status."
      );
    } finally {
      setActionLoading(false);
    }
  };

  // ----------------------------------------
  // RESOLVE COMPLAINT
  // ----------------------------------------

  const handleResolve = async () => {
    if (!selectedComplaint || !canResolve) return;

    if (resolution.trim().length < 10) {
      setActionError(
        "Resolution must contain at least 10 characters."
      );
      return;
    }

    try {
      setActionLoading(true);
      setActionError("");

      await resolveComplaint(
        selectedComplaint._id,
        resolution.trim()
      );

      await refreshSelectedComplaint();
    } catch (err) {
      setActionError(
        err.response?.data?.message ||
          err.message ||
          "Unable to resolve complaint."
      );
    } finally {
      setActionLoading(false);
    }
  };

  // ----------------------------------------
  // REJECT COMPLAINT
  // ----------------------------------------

  const handleReject = async () => {
    if (!selectedComplaint || !canResolve) return;

    if (rejectionReason.trim().length < 5) {
      setActionError(
        "Rejection reason must contain at least 5 characters."
      );
      return;
    }

    if (
      !window.confirm(
        "Are you sure you want to reject this complaint?"
      )
    ) {
      return;
    }

    try {
      setActionLoading(true);
      setActionError("");

      await rejectComplaint(
        selectedComplaint._id,
        rejectionReason.trim()
      );

      await refreshSelectedComplaint();
    } catch (err) {
      setActionError(
        err.response?.data?.message ||
          err.message ||
          "Unable to reject complaint."
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleAssign = async () => {
    if (!selectedComplaint || !assigneeId) return;
    try { setActionLoading(true); setActionError(""); await assignComplaint(selectedComplaint._id, assigneeId, assignmentDepartmentId); await refreshSelectedComplaint(); }
    catch (err) { setActionError(err.response?.data?.message || "Unable to assign complaint."); }
    finally { setActionLoading(false); }
  };
  const handleRemark = async () => {
    if (!selectedComplaint || internalRemark.trim().length < 2) return;
    try { setActionLoading(true); setActionError(""); await addComplaintRemark(selectedComplaint._id, internalRemark); setInternalRemark(""); await refreshSelectedComplaint(); }
    catch (err) { setActionError(err.response?.data?.message || "Unable to add internal remark."); }
    finally { setActionLoading(false); }
  };
  const handleReopen = async () => {
    if (!selectedComplaint || reopenReason.trim().length < 5) return;
    try { setActionLoading(true); setActionError(""); await reopenComplaint(selectedComplaint._id, reopenReason); setReopenReason(""); await refreshSelectedComplaint(); }
    catch (err) { setActionError(err.response?.data?.message || "Unable to reopen complaint."); }
    finally { setActionLoading(false); }
  };

  const handleClarification = async () => {
    if (!selectedComplaint || !canResolve || statusDescription.trim().length < 5) return;
    try { setActionLoading(true); setActionError(""); await requestComplaintClarification(selectedComplaint._id, statusDescription); setStatusDescription(""); await refreshSelectedComplaint(); }
    catch (err) { setActionError(err.response?.data?.message || "Unable to request clarification."); }
    finally { setActionLoading(false); }
  };

  const handleClose = async () => {
    if (!selectedComplaint || !canResolve) return;
    try { setActionLoading(true); setActionError(""); await closeComplaint(selectedComplaint._id, "Grievance closed after resolution"); await refreshSelectedComplaint(); }
    catch (err) { setActionError(err.response?.data?.message || "Unable to close grievance."); }
    finally { setActionLoading(false); }
  };
  useEffect(() => { if (!canAssign) return; getComplaintAssignees().then(result => setAssignees(result?.data?.staff || [])).catch(() => setAssignees([])); }, [canAssign]);

  // ========================================
  // STATISTICS
  // ========================================

  const statistics = useMemo(() => {
    const total = pagination.total;

    return [
      {
        title: "Total Grievances",
        value: total,
        icon: MessageSquare,
      },
      {
        title: "Submitted",
        value: complaints.filter(
          (item) => item.status === "submitted"
        ).length,
        icon: Clock3,
      },
      {
        title: "In Progress",
        value: complaints.filter((item) =>
          [
            "under_review",
            "assigned",
            "in_progress",
          ].includes(item.status)
        ).length,
        icon: AlertCircle,
      },
      {
        title: "Resolved",
        value: complaints.filter(
          (item) => item.status === "resolved"
        ).length,
        icon: CheckCircle2,
      },
      {
        title: "Rejected",
        value: complaints.filter(
          (item) => item.status === "rejected"
        ).length,
        icon: XCircle,
      },
    ];
  }, [complaints, pagination.total]);

  // ----------------------------------------
  // CLEAR FILTERS
  // ----------------------------------------

  const clearFilters = () => {
    setSearch("");
    setStatus("");
    setCategory("");
    setPriority("");
    setWorkflow("");
    setPage(1);
  };

  const saveSlaPolicy = async (event) => {
    event.preventDefault();
    try {
      const holidays = holidayInput.split(/\s+/).filter(Boolean);
      const result = await updateComplaintConfiguration({ enabled: slaPolicy.enabled, studentWorkingDays: Number(slaPolicy.studentWorkingDays), staffWorkingDays: Number(slaPolicy.staffWorkingDays), reminderLeadDays: Number(slaPolicy.reminderLeadDays), escalationAfterDays: Number(slaPolicy.escalationAfterDays), holidays });
      setSlaPolicy(result.data.policy); setHolidayInput(holidays.join("\n")); setConfigMessage("Resolution policy saved. New grievances use the updated due dates.");
    } catch (err) { setConfigMessage(err.response?.data?.message || "Unable to save SLA policy."); }
  };
  const addCategory = async (event) => {
    event.preventDefault();
    try { await createComplaintCategory({ slug: categoryDraft.slug.trim().toLowerCase(), label: categoryDraft.label.trim(), isSensitive: categoryDraft.isSensitive }); const result = await getComplaintCategories(canConfigure); setCategoryRecords(result?.data?.categories || []); setCategoryDraft({ slug: "", label: "", isSensitive: false }); setConfigMessage("Category added."); }
    catch (err) { setConfigMessage(err.response?.data?.message || "Unable to add category."); }
  };
  const toggleCategory = async (item) => {
    try { await updateComplaintCategory(item.slug, { isActive: !item.isActive }); const result = await getComplaintCategories(canConfigure); setCategoryRecords(result?.data?.categories || []); }
    catch (err) { setConfigMessage(err.response?.data?.message || "Unable to update category."); }
  };
  const saveCategory = async (item) => {
    try { await updateComplaintCategory(item.slug, { label: item.label, isSensitive: item.isSensitive }); const result = await getComplaintCategories(canConfigure); setCategoryRecords(result?.data?.categories || []); setConfigMessage("Category updated."); }
    catch (err) { setConfigMessage(err.response?.data?.message || "Unable to update category."); }
  };

  // ========================================
  // RENDER
  // ========================================

  return (
    <div className="admin-layout">

      <AdminSidebar
        activePath="/admin/complaints"
        onLogout={handleLogout}
      />

      <main className="admin-main">

        <div className="complaints-page">

          {/* HEADER */}

          <header className="complaints-header">

            <div>
              <span className="complaints-eyebrow">
                CAMPUS ADMINISTRATION
              </span>

              <h1>Grievance Management</h1>

              <p>
                Review, assign, and resolve institutional grievances.
              </p>
            </div>

            <button
              type="button"
              className="complaints-refresh-button"
              onClick={loadComplaints}
              disabled={loading}
            >
              <RefreshCw size={16} />
              Refresh
            </button>

          </header>

          {/* REAL-TIME NOTIFICATION */}

          {realtimeNotice && (
            <div
              className="complaints-alert"
              role="status"
              aria-live="polite"
            >
              <CheckCircle2 size={18} />

              <span>{realtimeNotice}</span>

              <button
                type="button"
                onClick={() => setRealtimeNotice("")}
                aria-label="Dismiss notification"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* STATISTICS */}

          <section className="complaints-stats-grid">

            {statistics.map((item) => {
              const Icon = item.icon;

              return (
                <article
                  className="complaints-stat-card"
                  key={item.title}
                >

                  <div className="complaints-stat-icon">
                    <Icon size={22} />
                  </div>

                  <div>
                    <span>{item.title}</span>

                    <strong>
                      {loading ? "..." : item.value}
                    </strong>
                  </div>

                </article>
              );
            })}

          </section>

          {canViewAnalytics && analytics && <section className="complaints-filter-card"><h2>{GRIEVANCE_TERMINOLOGY.departmentPerformance}</h2><div className="complaints-table-wrapper"><table className="complaints-table"><thead><tr><th>{GRIEVANCE_TERMINOLOGY.department}</th><th>Grievances</th><th>Resolved</th><th>Overdue</th></tr></thead><tbody>{analytics.department.map((row, index) => <tr key={`${row.department}-${index}`}><td>{row.department}</td><td>{row.count}</td><td>{row.resolved}</td><td>{row.overdue}</td></tr>)}</tbody></table></div><h3>By status</h3><p>{analytics.status.map(item => `${label(item._id)}: ${item.count}`).join(" · ") || "No data"}</p><h3>By category</h3><p>{analytics.category.map(item => `${label(item._id)}: ${item.count}`).join(" · ") || "No data"}</p><p>Counts follow your grievance visibility permissions.</p></section>}

          {canConfigure && slaPolicy && <details className="complaints-filter-card"><summary>Grievance categories and resolution policy</summary><p>UGC timelines are reference defaults; these settings define FixLoop deadlines.</p><form onSubmit={saveSlaPolicy} className="complaints-management-actions"><label><input type="checkbox" checked={slaPolicy.enabled} onChange={event => setSlaPolicy({ ...slaPolicy, enabled: event.target.checked })} /> Enable deadline tracking</label><label>Student working days<input type="number" min="1" max="365" value={slaPolicy.studentWorkingDays} onChange={event => setSlaPolicy({ ...slaPolicy, studentWorkingDays: event.target.value })} /></label><label>Teaching/non-teaching staff working days<input type="number" min="1" max="365" value={slaPolicy.staffWorkingDays} onChange={event => setSlaPolicy({ ...slaPolicy, staffWorkingDays: event.target.value })} /></label><label>Reminder lead time (working days)<input type="number" min="0" max="90" value={slaPolicy.reminderLeadDays} onChange={event => setSlaPolicy({ ...slaPolicy, reminderLeadDays: event.target.value })} /></label><label>Escalate (working days after deadline)<input type="number" min="0" max="90" value={slaPolicy.escalationAfterDays} onChange={event => setSlaPolicy({ ...slaPolicy, escalationAfterDays: event.target.value })} /></label><label>Institution holidays (YYYY-MM-DD, one per line)<textarea rows="3" value={holidayInput} onChange={event => setHolidayInput(event.target.value)} /></label><button className="complaints-action-primary">Save policy</button></form><h3>Categories</h3>{categoryRecords.map(item => <div key={item.slug} className="complaints-category-row"><input aria-label={`${item.slug} category display name`} value={item.label} onChange={event => setCategoryRecords(records => records.map(category => category.slug === item.slug ? { ...category, label: event.target.value } : category))} /><label><input type="checkbox" checked={item.isSensitive} disabled={["ragging", "harassment", "harassment_discrimination"].includes(item.slug)} onChange={event => setCategoryRecords(records => records.map(category => category.slug === item.slug ? { ...category, isSensitive: event.target.checked } : category))} /> Confidential</label><button type="button" onClick={() => saveCategory(item)}>Save</button><button type="button" onClick={() => toggleCategory(item)}>{item.isActive ? "Deactivate" : "Reactivate"}</button></div>)}<form onSubmit={addCategory} className="complaints-management-actions"><h3>Add category</h3><label>Category key<input required pattern="[a-z][a-z0-9_]{1,49}" value={categoryDraft.slug} onChange={event => setCategoryDraft({ ...categoryDraft, slug: event.target.value })} /></label><label>Display name<input required minLength="2" maxLength="80" value={categoryDraft.label} onChange={event => setCategoryDraft({ ...categoryDraft, label: event.target.value })} /></label><label><input type="checkbox" checked={categoryDraft.isSensitive} onChange={event => setCategoryDraft({ ...categoryDraft, isSensitive: event.target.checked })} /> Confidential category</label><button className="complaints-action-secondary">Add category</button></form>{configMessage && <p role="status">{configMessage}</p>}</details>}

          {/* ERROR */}

          {error && (
            <div className="complaints-alert" role="alert">

              <AlertCircle size={18} />

              <span>{error}</span>

              <button
                type="button"
                onClick={loadComplaints}
              >
                Retry
              </button>

            </div>
          )}

          {/* FILTERS */}

          <section className="complaints-filter-card">

            <div className="complaints-filter-heading">
              <Filter size={18} />
              <h2>Filter Grievances</h2>
            </div>

            <div className="complaints-filter-grid">

              <label className="complaints-search">

                <Search size={17} />

                <input
                  type="search"
                  placeholder="Search title or complaint number..."
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                />

              </label>

              <select
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
                aria-label="Filter by status"
              >
                <option value="">All statuses</option>

                {STATUS_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {label(item)}
                  </option>
                ))}

              </select>

              <select
                value={category}
                onChange={(event) => {
                  setCategory(event.target.value);
                  setPage(1);
                }}
                aria-label="Filter by category"
              >
                <option value="">All categories</option>

                {(categoryRecords.filter(item => item.isActive).map(item => item.slug).length ? categoryRecords.filter(item => item.isActive).map(item => item.slug) : CATEGORY_OPTIONS).map((item) => (
                  <option key={item} value={item}>
                    {categoryRecords.find(record => record.slug === item)?.label || label(item)}
                  </option>
                ))}

              </select>

              <select
                value={priority}
                onChange={(event) => {
                  setPriority(event.target.value);
                  setPage(1);
                }}
                aria-label="Filter by priority"
              >
                <option value="">All priorities</option>

                {PRIORITY_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {label(item)}
                  </option>
                ))}

              </select>

              <select value={workflow} onChange={(event) => { setWorkflow(event.target.value); setPage(1); }} aria-label="Filter grievance workflow"><option value="">All workflows</option><option value="standard">Institutional grievances</option><option value="anti_ragging">Confidential Anti-Ragging</option></select>

              <button
                type="button"
                className="complaints-clear-button"
                onClick={clearFilters}
              >
                Clear filters
              </button>

            </div>

          </section>

          {/* COMPLAINT TABLE */}

          <section className="complaints-table-card">

            <div className="complaints-table-heading">

              <div>
                <h2>Grievance Records</h2>

                <p>
                  {pagination.total} grievance(s) found
                </p>
              </div>

            </div>

            {loading ? (

              <div className="complaints-loading">
                <RefreshCw
                  size={24}
                  className="complaints-spin"
                />
                <p>Loading grievances...</p>
              </div>

            ) : complaints.length === 0 ? (

              <div className="complaints-empty">
                <MessageSquare size={34} />
                <h3>No grievances found</h3>
                <p>
                  Try changing your filters or search term.
                </p>
              </div>

            ) : (

              <div className="complaints-table-wrapper">

                <table className="complaints-table">

                  <thead>
                    <tr>
                      <th>Grievance Particulars</th>
                      <th>Category</th>
                      <th>Grievant</th>
                      <th>Priority</th>
                      <th>Status</th>
                      <th>Date</th>
                      <th>Resolution Due Date</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>

                    {complaints.map((item) => (

                      <tr key={item._id || item.id}>

                        <td>
                          <strong>{item.title}</strong>
                          <small>{GRIEVANCE_TERMINOLOGY.referenceId}: {item.complaintNumber}</small>
                        </td>

                        <td>{categoryRecords.find(record => record.slug === item.category)?.label || label(item.category)}{(item.workflow === "anti_ragging" || item.category === "ragging") && <small>Confidential Anti-Ragging</small>}</td>

                        <td>
                          {getPersonName(item.submittedBy)}
                        </td>

                        <td>
                          <span
                            className={`complaints-priority priority-${item.priority}`}
                          >
                            {label(item.priority)}
                          </span>
                        </td>

                        <td>
                          <span
                            className={`complaints-status status-${item.status}`}
                          >
                            {label(item.status)}
                          </span>
                        </td>

                        <td>
                          {item.createdAt
                            ? new Date(
                                item.createdAt
                              ).toLocaleDateString()
                            : "—"}
                        </td>

                        <td>{item.dueAt ? new Date(item.dueAt).toLocaleDateString() : item.workflow === "anti_ragging" ? "Council workflow" : "—"}{item.escalatedAt && <small>Escalated</small>}</td>

                        <td>
                          <button
                            type="button"
                            className="complaints-view-button"
                            onClick={() => openComplaint(item)}
                            disabled={actionLoading}
                          >
                            <Eye size={15} />
                            View
                          </button>
                        </td>

                      </tr>

                    ))}

                  </tbody>

                </table>

              </div>

            )}

            {/* PAGINATION */}

            {!loading && pagination.totalPages > 1 && (

              <div className="complaints-pagination">

                <span>
                  Page {pagination.page} of {pagination.totalPages}
                </span>

                <div>

                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((value) => value - 1)}
                  >
                    Previous
                  </button>

                  <button
                    type="button"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((value) => value + 1)}
                  >
                    Next
                  </button>

                </div>

              </div>

            )}

          </section>

        </div>

      </main>

      {/* ================================== */}
      {/* COMPLAINT DETAILS MODAL */}
      {/* ================================== */}

      {selectedComplaint && (

        <div
          className="complaints-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedComplaint(null);
            }
          }}
        >

          <section
            className="complaints-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="complaint-modal-title"
          >

            {/* MODAL HEADER */}

            <header className="complaints-modal-header">

              <div>
                <span>GRIEVANCE DETAILS</span>

                <h2 id="complaint-modal-title">
                  {selectedComplaint.complaintNumber}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedComplaint(null)}
                aria-label="Close grievance details"
              >
                <X size={20} />
              </button>

            </header>

            {actionError && (
              <div className="complaints-alert" role="alert">
                {actionError}
              </div>
            )}

            <div className="complaints-modal-body">

              <h3>{selectedComplaint.title}</h3>

              <p className="complaints-description">
                {selectedComplaint.description}
              </p>

              {/* DETAILS */}

              <div className="complaints-detail-grid">

                <div>
                  <span>Category</span>
                  <strong>
                    {label(selectedComplaint.category)}
                  </strong>
                </div>

                <div>
                  <span>Priority</span>
                  <strong>
                    {label(selectedComplaint.priority)}
                  </strong>
                </div>

                <div>
                  <span>Status</span>
                  <strong>
                    {label(selectedComplaint.status)}
                  </strong>
                </div>

                <div>
                  <span>Grievant</span>
                  <strong>
                    {getPersonName(selectedComplaint.submittedBy)}
                  </strong>
                </div>

                <div>
                  <span>Designated Nodal Officer</span>
                  <strong>
                    {getPersonName(selectedComplaint.assignedTo)}
                  </strong>
                </div>

                <div>
                  <span>Concerned Department</span>
                  <strong>
                    {selectedComplaint.department?.name ||
                      "Not specified"}
                  </strong>
                </div>

                <div><span>Resolution Due Date</span><strong>{selectedComplaint.dueAt ? new Date(selectedComplaint.dueAt).toLocaleDateString() : selectedComplaint.workflow === "anti_ragging" ? "Council workflow" : "Not configured"}</strong></div>
                {selectedComplaint.escalatedAt && <div><span>SLA status</span><strong>Escalated {new Date(selectedComplaint.escalatedAt).toLocaleString()}</strong></div>}

              </div>

              {/* RESOLUTION */}

              {selectedComplaint.resolution && (

                <div className="complaints-resolution-box">
                  <strong>Resolution</strong>
                  <p>{selectedComplaint.resolution}</p>
                </div>

              )}

              {/* REJECTION REASON */}

              {selectedComplaint.rejectionReason && (

                <div className="complaints-resolution-box">
                  <strong>Rejection Reason</strong>
                  <p>{selectedComplaint.rejectionReason}</p>
                </div>

              )}

              {/* HISTORY */}

              {Array.isArray(selectedComplaint.history) &&
                selectedComplaint.history.length > 0 && (

                  <section className="complaints-history">

                    <h3>{GRIEVANCE_TERMINOLOGY.actionHistory}</h3>

                    {selectedComplaint.history.map((entry) => (

                      <article key={entry._id}>

                        <strong>
                          {label(entry.action)}
                        </strong>

                        <p>{entry.description}</p>

                        <small>
                          {entry.actorType === "system" ? "System" : getPersonName(entry.performedBy)} · {entry.createdAt
                            ? new Date(
                                entry.createdAt
                              ).toLocaleString()
                            : ""}
                        </small>

                      </article>

                    ))}

                  </section>

                )}

              {/* MANAGEMENT ACTIONS */}

              {canResolve &&
                !["resolved", "rejected", "closed"].includes(
                  selectedComplaint.status
                ) && (

                  <div className="complaints-management-actions">

                    <h3>Manage Grievance</h3>

                    <label>
                      Update Status

                      <select
                        value={newStatus}
                        onChange={(event) =>
                          setNewStatus(event.target.value)
                        }
                      >
                        <option value="under_review">
                          Under Review
                        </option>

                        <option value="in_progress">
                          In Progress
                        </option>
                      </select>

                    </label>

                    <label>
                      Update Description

                      <textarea
                        rows="2"
                        value={statusDescription}
                        onChange={(event) =>
                          setStatusDescription(event.target.value)
                        }
                        placeholder="Add an optional update..."
                      />

                    </label>

                    <button
                      type="button"
                      className="complaints-action-secondary"
                      onClick={handleStatusUpdate}
                      disabled={actionLoading}
                    >
                      {actionLoading
                        ? "Updating..."
                        : "Update Status"}
                    </button>

                    <button type="button" className="complaints-action-secondary" onClick={handleClarification} disabled={actionLoading || statusDescription.trim().length < 5}>Request clarification</button>

                    <label>
                      Resolution Details

                      <textarea
                        rows="3"
                        value={resolution}
                        onChange={(event) =>
                          setResolution(event.target.value)
                        }
                        placeholder="Explain how the grievance was resolved..."
                      />

                    </label>

                    <button
                      type="button"
                      className="complaints-action-primary"
                      onClick={handleResolve}
                      disabled={actionLoading}
                    >
                      {actionLoading
                        ? "Processing..."
                        : "Mark as Resolved"}
                    </button>

                    <label>
                      Rejection Reason

                      <textarea
                        rows="2"
                        value={rejectionReason}
                        onChange={(event) =>
                          setRejectionReason(event.target.value)
                        }
                        placeholder="Provide a reason for rejection..."
                      />

                    </label>

                    <button
                      type="button"
                      className="complaints-action-danger"
                      onClick={handleReject}
                      disabled={actionLoading}
                    >
                      {actionLoading
                        ? "Processing..."
                        : "Reject Grievance"}
                    </button>

                  </div>

                )}

              {selectedComplaint.internalRemarks?.length > 0 && <section className="complaints-history"><h3>Confidential Investigation Notes</h3>{selectedComplaint.internalRemarks.map(entry => <article key={entry._id}><strong>{getPersonName(entry.performedBy)}</strong><p>{entry.description}</p><small>{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : ""}</small></article>)}</section>}

              {/* ASSIGNMENT NOTICE */}

              {canAssign &&
                !["resolved", "rejected", "closed"].includes(
                  selectedComplaint.status
                ) && (

                  <div className="complaints-management-actions"><h3>Department and nodal officer assignment</h3><label>Concerned Department<select value={assignmentDepartmentId} onChange={event => { setAssignmentDepartmentId(event.target.value); setAssigneeId(""); }}><option value="">Keep current department</option>{[...new Map(assignees.filter(person => person.department?._id).map(person => [person.department._id, person.department])).values()].map(dept => <option key={dept._id} value={dept._id}>{dept.name}</option>)}</select></label><label>Designated Nodal Officer<select value={assigneeId} onChange={event => setAssigneeId(event.target.value)}><option value="">Select active staff member</option>{assignees.filter(person => !assignmentDepartmentId || person.department?._id === assignmentDepartmentId).map(person => <option key={person._id} value={person._id}>{getPersonName(person)} · {(person.roles || []).join(", ")}</option>)}</select></label><button type="button" className="complaints-action-secondary" disabled={actionLoading || !assigneeId} onClick={handleAssign}>Assign grievance</button></div>

                )}

              {canResolve && <div className="complaints-management-actions"><h3>Confidential Investigation Notes</h3><label>Visible only to authorized grievance personnel<textarea rows="2" maxLength="1000" value={internalRemark} onChange={event => setInternalRemark(event.target.value)} /></label><button type="button" className="complaints-action-secondary" disabled={actionLoading || internalRemark.trim().length < 2} onClick={handleRemark}>Add investigation note</button></div>}
              {canResolve && ["resolved", "rejected", "closed"].includes(selectedComplaint.status) && <div className="complaints-management-actions"><h3>{selectedComplaint.status === "closed" ? "Reopen grievance" : "Close or reopen grievance"}</h3>{selectedComplaint.status !== "closed" && <button type="button" className="complaints-action-secondary" disabled={actionLoading} onClick={handleClose}>Close grievance</button>}<label>Reason<textarea rows="2" maxLength="1000" value={reopenReason} onChange={event => setReopenReason(event.target.value)} /></label><button type="button" className="complaints-action-secondary" disabled={actionLoading || reopenReason.trim().length < 5} onClick={handleReopen}>Reopen grievance</button></div>}

            </div>

          </section>

        </div>

      )}

    </div>
  );
}

export default ComplaintsManagement;
