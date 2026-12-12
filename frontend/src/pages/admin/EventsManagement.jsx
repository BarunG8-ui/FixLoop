
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import AdminSidebar from "../../components/admin/AdminSidebar";
import api from "../../services/api";
import {
  getEvents,
  getEligibleCoordinators,
  createEvent,
  updateEvent,
  submitEventForApproval,
  approveEvent,
  rejectEvent,
  updateEventStatus,
  deleteEvent,
} from "../../services/eventService";
import "./EventsManagement.css";
import { ADMIN_TERMINOLOGY } from "../../terminology";
import { isEndTimeAfterStart, toEventTime } from "../../utils/eventTime";

const CATEGORIES = [
  "academic",
  "cultural",
  "technical",
  "sports",
  "workshop",
  "seminar",
  "fest",
  "other",
];

const STATUSES = [
  "draft",
  "pending_approval",
  "rejected",
  "published",
  "ongoing",
  "completed",
  "cancelled",
];

const initialForm = {
  title: "",
  description: "",
  category: "academic",
  venue: "",
  startDate: "",
  endDate: "",
  startTime: "",
  endTime: "",
  coordinator: "",
  department: "",
  capacity: "",
  registrationRequired: false,
  registrationDeadline: "",
};

const titleCase = (value = "") =>
  value
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

const errorMessage = (error) =>
  error?.response?.data?.message ||
  error?.message ||
  "Something went wrong.";

function EventsManagement() {
  const { user, hasPermission, logout } = useAuth();
  const canCreate = hasPermission("events:create");
  const canUpdate = hasPermission("events:update");
  const canApprove = hasPermission("events:approve");
  const canDelete = hasPermission("events:delete");
  const canSubmitEvent = (event) => (
    (canUpdate && (!user?.roles?.includes("event_coordinator") || user?.roles?.includes("admin"))) ||
    (canCreate && String(event.createdBy?._id || event.createdBy || "") === String(user?._id || user?.id || ""))
  );
  const [events, setEvents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [coordinators, setCoordinators] = useState([]);

  const [statistics, setStatistics] = useState({
    total: 0,
    published: 0,
    pendingApproval: 0,
    completed: 0,
  });

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [department, setDepartment] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [viewingEvent, setViewingEvent] = useState(null);
  const [rejectingEvent, setRejectingEvent] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [form, setForm] = useState(initialForm);

  const loadSupportingData = useCallback(async () => {
    const requests = [];
    if (hasPermission("departments:read")) requests.push(api.get("/departments", { params: { limit: 100 } }).then(response => {
      const data = response.data?.data;
      setDepartments(Array.isArray(data) ? data : data?.departments || data?.items || []);
    }));
    if (canCreate) requests.push(getEligibleCoordinators().then(response => setCoordinators(response.data?.coordinators || [])));
    const results = await Promise.allSettled(requests);
    results.filter(result => result.status === "rejected").forEach(result => console.error("Unable to load event form options:", result.reason));
  }, [hasPermission, canCreate]);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await getEvents({
        page: pagination.page,
        limit: pagination.limit,
        search,
        category,
        status,
        department,
      });

      setEvents(result.data?.events || []);
      setStatistics(
        result.data?.statistics || {
          total: 0,
          published: 0,
          pendingApproval: 0,
          completed: 0,
        }
      );

      setPagination((previous) => ({
        ...previous,
        ...(result.data?.pagination || {}),
      }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [
    pagination.page,
    pagination.limit,
    search,
    category,
    status,
    department,
  ]);

  useEffect(() => {
    loadSupportingData();
  }, [loadSupportingData]);

  useEffect(() => {
    const timer = setTimeout(loadEvents, 250);
    return () => clearTimeout(timer);
  }, [loadEvents]);

  const setFilter = (setter, value) => {
    setter(value);
    setPagination((previous) => ({ ...previous, page: 1 }));
  };

  const openCreate = () => {
    setEditingEvent(null);
    setForm(initialForm);
    setError("");
    setModalOpen(true);
  };

  const openEdit = (event) => {
    setEditingEvent(event);
    setForm({
      title: event.title || "",
      description: event.description || "",
      category: event.category || "academic",
      venue: event.venue || "",
      startDate: event.startDate?.slice(0, 10) || "",
      endDate: event.endDate?.slice(0, 10) || "",
      startTime: toEventTime(event.startTime),
      endTime: toEventTime(event.endTime),
      coordinator: event.coordinator?._id || "",
      department: event.department?._id || "",
      capacity: event.capacity || "",
      registrationRequired: Boolean(event.registrationRequired),
      registrationDeadline: event.registrationDeadline?.slice(0, 10) || "",
    });
    setError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingEvent(null);
    setForm(initialForm);
  };

  const handleFormChange = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");

    if (
      !form.title.trim() ||
      !form.description.trim() ||
      !form.venue.trim() ||
      !form.startDate ||
      !form.endDate ||
      !form.startTime ||
      !form.endTime
    ) {
      setError("Please complete all required fields.");
      return;
    }

    if (form.endDate < form.startDate) {
      setError("End date cannot be before start date.");
      return;
    }

    if (
      form.startDate === form.endDate &&
      !isEndTimeAfterStart(form.startTime, form.endTime)
    ) {
      setError("End time must be later than start time.");
      return;
    }

    if (
      form.registrationDeadline &&
      form.registrationDeadline > form.startDate
    ) {
      setError("Registration deadline cannot be after event start date.");
      return;
    }

    const payload = {
      ...form,
      startTime: toEventTime(form.startTime),
      endTime: toEventTime(form.endTime),
      title: form.title.trim(),
      description: form.description.trim(),
      venue: form.venue.trim(),
      coordinator: form.coordinator || null,
      department: form.department || null,
      capacity: form.capacity ? Number(form.capacity) : null,
      registrationDeadline: form.registrationDeadline || null,
    };

    setSaving(true);

    try {
      if (editingEvent) {
        await updateEvent(editingEvent._id, payload);
        setNotice("Event updated successfully.");
      } else {
        await createEvent(payload);
        setNotice("Event created successfully as a draft.");
      }

      setModalOpen(false);
      setEditingEvent(null);
      setForm(initialForm);
      await loadEvents();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (action, event) => {
    setError("");
    setNotice("");

    try {
      if (action === "delete") {
        if (!window.confirm(`Permanently delete "${event.title}"?`)) return;
        await deleteEvent(event._id);
        setNotice("Event deleted successfully.");
      }

      if (action === "submit") {
        await submitEventForApproval(event._id);
        setNotice("Event submitted for approval.");
      }

      if (action === "approve") {
        if (!window.confirm(`Approve and publish "${event.title}"?`)) return;
        await approveEvent(event._id);
        setNotice("Event approved and published.");
      }

      if (action === "reject") {
        setRejectingEvent(event);
        setRejectionReason("");
        return;
      }

      if (action === "ongoing" || action === "completed") {
        await updateEventStatus(event._id, action);
        setNotice(`Event marked ${action}.`);
      }

      if (action === "cancelled") {
        const reason = window.prompt("Enter cancellation reason:");
        if (reason === null) return;
        await updateEventStatus(event._id, "cancelled", reason);
        setNotice("Event cancelled.");
      }

      await loadEvents();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const submitRejection = async (event) => {
    if (rejectionReason.trim().length < 5) { setError("Please enter a rejection reason of at least 5 characters."); return; }
    setSaving(true); setError("");
    try {
      await rejectEvent(event._id, rejectionReason.trim());
      setRejectingEvent(null); setNotice("Event rejected. The coordinator can revise and resubmit it."); await loadEvents();
    } catch (err) { setError(errorMessage(err)); }
    finally { setSaving(false); }
  };

  const canEditItem = (item) => canUpdate && (!user?.roles?.includes("event_coordinator") || String(item.createdBy?._id || item.createdBy || "") === String(user?._id || user?.id || ""));
  const canDeleteItem = (item) => canDelete && (!user?.roles?.includes("event_coordinator") || String(item.createdBy?._id || item.createdBy || "") === String(user?._id || user?.id || ""));

  const formatDate = (date) => {
    if (!date) return "—";
    return new Date(date).toLocaleDateString(undefined, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const handleLogout = async () => {
    await logout();
    window.location.href = "/login";
  };

  return (
    <div className="events-page">
      <AdminSidebar activePath="/admin/events" onLogout={handleLogout} />

      <main className="events-main">
        <header className="events-header">
          <div>
            <span className="events-eyebrow">CAMPUS ADMINISTRATION</span>
            <h1>{ADMIN_TERMINOLOGY.events}</h1>
            <p>Create, coordinate, approve and manage campus events.</p>
          </div>

          {canCreate && <button className="events-primary-btn" onClick={openCreate}>
            ＋ Create Event
          </button>}
        </header>

        {error && !modalOpen && (
          <div className="events-alert events-error">{error}</div>
        )}
        {notice && (
          <div className="events-alert events-success">{notice}</div>
        )}

        <section className="events-stats">
          <article>
            <span className="events-stat-icon">▦</span>
            <div>
              <small>Total Events</small>
              <strong>{statistics.total}</strong>
            </div>
          </article>
          <article>
            <span className="events-stat-icon published-icon">✓</span>
            <div>
              <small>Published</small>
              <strong>{statistics.published}</strong>
            </div>
          </article>
          <article>
            <span className="events-stat-icon pending-icon">◷</span>
            <div>
              <small>Pending Approval</small>
              <strong>{statistics.pendingApproval}</strong>
            </div>
          </article>
          <article>
            <span className="events-stat-icon completed-icon">★</span>
            <div>
              <small>Completed</small>
              <strong>{statistics.completed}</strong>
            </div>
          </article>
        </section>

        <section className="events-directory">
          <div className="events-directory-heading">
            <div>
              <h2>Event Directory</h2>
              <p>View and manage all campus events.</p>
            </div>
            <span>{pagination.total} records</span>
          </div>

          <div className="events-filters">
            <input
              type="search"
              placeholder="Search events or venues..."
              value={search}
              onChange={(event) => setFilter(setSearch, event.target.value)}
            />

            <select
              value={category}
              onChange={(event) => setFilter(setCategory, event.target.value)}
            >
              <option value="">All Categories</option>
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {titleCase(item)}
                </option>
              ))}
            </select>

            <select
              value={department}
              onChange={(event) =>
                setFilter(setDepartment, event.target.value)
              }
            >
              <option value="">All Departments</option>
              {departments.map((item) => (
                <option key={item._id} value={item._id}>
                  {item.name}
                </option>
              ))}
            </select>

            <select
              value={status}
              onChange={(event) => setFilter(setStatus, event.target.value)}
            >
              <option value="">All Statuses</option>
              {STATUSES.map((item) => (
                <option key={item} value={item}>
                  {titleCase(item)}
                </option>
              ))}
            </select>
          </div>

          <div className="events-table-wrap">
            <table className="events-table">
              <thead>
                <tr>
                  <th>EVENT</th>
                  <th>CATEGORY</th>
                  <th>DATE & TIME</th>
                  <th>VENUE</th>
                  <th>COORDINATOR</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7" className="events-empty">
                      Loading events...
                    </td>
                  </tr>
                ) : events.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="events-empty">
                      No events found. Create your first campus event.
                    </td>
                  </tr>
                ) : (
                  events.map((event) => (
                    <tr key={event._id}>
                      <td>
                        <strong className="events-title">{event.title}</strong>
                        <small>{event.department?.name || "General"}</small>
                      </td>
                      <td>{titleCase(event.category)}</td>
                      <td>
                        <strong>{formatDate(event.startDate)}</strong>
                        <small>
                          {event.startTime} – {event.endTime}
                        </small>
                      </td>
                      <td>{event.venue}</td>
                      <td>
                        {event.coordinator
                          ? `${event.coordinator.firstName} ${event.coordinator.lastName}`
                          : "Not assigned"}
                      </td>
                      <td>
                        <span className={`events-status status-${event.status}`}>
                          {titleCase(event.status)}
                        </span>
                        {event.status === "rejected" && event.rejectionReason && (
                          <small className="events-rejection-reason">Reason: {event.rejectionReason}</small>
                        )}
                      </td>
                      <td>
                        <div className="events-actions">
                          <button onClick={() => setViewingEvent(event)}>View</button>
                          {canEditItem(event) && <button onClick={() => openEdit(event)}>Edit</button>}

                          {canSubmitEvent(event) && ["draft", "rejected"].includes(event.status) && (
                            <button onClick={() => handleAction("submit", event)}>
                              Submit
                            </button>
                          )}

                          {canApprove && event.status === "pending_approval" && (
                            <>
                              <button onClick={() => handleAction("approve", event)}>Approve and publish</button>
                              <button onClick={() => handleAction("reject", event)}>Reject</button>
                            </>
                          )}

                          {canUpdate && event.status === "published" && (
                            <button
                              onClick={() => handleAction("ongoing", event)}
                            >
                              Start
                            </button>
                          )}

                          {canUpdate && event.status === "ongoing" && (
                            <button
                              onClick={() => handleAction("completed", event)}
                            >
                              Complete
                            </button>
                          )}

                          {canUpdate && ["published", "ongoing"].includes(event.status) && (
                            <button
                              onClick={() => handleAction("cancelled", event)}
                            >
                              Cancel
                            </button>
                          )}

                          {canDeleteItem(event) && <button
                            className="events-delete-btn"
                            onClick={() => handleAction("delete", event)}
                          >
                            Delete
                          </button>}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="events-pagination">
            <span>
              Showing {events.length ? (pagination.page - 1) * pagination.limit + 1 : 0}
              {" – "}
              {Math.min(pagination.page * pagination.limit, pagination.total)}
              {" of "}
              {pagination.total}
            </span>
            <div>
              <button
                disabled={pagination.page <= 1 || loading}
                onClick={() =>
                  setPagination((p) => ({ ...p, page: p.page - 1 }))
                }
              >
                Previous
              </button>
              <strong>
                Page {pagination.page} of {Math.max(pagination.totalPages, 1)}
              </strong>
              <button
                disabled={pagination.page >= pagination.totalPages || loading}
                onClick={() =>
                  setPagination((p) => ({ ...p, page: p.page + 1 }))
                }
              >
                Next
              </button>
            </div>
          </div>
        </section>
      </main>

      {modalOpen && (
        <div className="events-modal-backdrop" onMouseDown={closeModal}>
          <section
            className="events-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="events-modal-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="events-modal-heading">
              <div>
                <span className="events-eyebrow">EVENT MANAGEMENT</span>
                <h2 id="events-modal-title">
                  {editingEvent ? "Edit Event" : "Create Campus Event"}
                </h2>
                <p>Enter event information and assign a coordinator.</p>
              </div>
              <button
                type="button"
                className="events-close-btn"
                onClick={closeModal}
              >
                ×
              </button>
            </div>

            {error && (
              <div className="events-alert events-error">{error}</div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="events-form-grid">
                <label className="events-full">
                  Event Title *
                  <input
                    name="title"
                    value={form.title}
                    onChange={handleFormChange}
                    maxLength={150}
                    required
                  />
                </label>

                <label className="events-full">
                  Description *
                  <textarea
                    name="description"
                    value={form.description}
                    onChange={handleFormChange}
                    rows="4"
                    maxLength={3000}
                    required
                  />
                </label>

                <label>
                  Category *
                  <select
                    name="category"
                    value={form.category}
                    onChange={handleFormChange}
                    required
                  >
                    {CATEGORIES.map((item) => (
                      <option key={item} value={item}>
                        {titleCase(item)}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Venue *
                  <input
                    name="venue"
                    value={form.venue}
                    onChange={handleFormChange}
                    required
                  />
                </label>

                <label>
                  Start Date *
                  <input
                    type="date"
                    name="startDate"
                    value={form.startDate}
                    onChange={handleFormChange}
                    required
                  />
                </label>

                <label>
                  End Date *
                  <input
                    type="date"
                    name="endDate"
                    value={form.endDate}
                    onChange={handleFormChange}
                    min={form.startDate || undefined}
                    required
                  />
                </label>

                <label>
                  Start Time *
                  <input
                    type="time"
                    name="startTime"
                    value={form.startTime}
                    onChange={handleFormChange}
                    required
                  />
                </label>

                <label>
                  End Time *
                  <input
                    type="time"
                    name="endTime"
                    value={form.endTime}
                    onChange={handleFormChange}
                    required
                  />
                </label>

                <label>
                  Department
                  <select
                    name="department"
                    value={form.department}
                    onChange={handleFormChange}
                  >
                    <option value="">General / All Departments</option>
                    {departments.map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Event Coordinator
                  <select
                    name="coordinator"
                    value={form.coordinator}
                    onChange={handleFormChange}
                  >
                    <option value="">Not assigned</option>
                    {coordinators.map((person) => (
                      <option key={person._id} value={person._id}>
                        {person.firstName} {person.lastName} ({person.roles?.[0]})
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Participant Capacity
                  <input
                    type="number"
                    name="capacity"
                    value={form.capacity}
                    onChange={handleFormChange}
                    min="1"
                    placeholder="Unlimited"
                  />
                </label>

                <label>
                  Registration Deadline
                  <input
                    type="date"
                    name="registrationDeadline"
                    value={form.registrationDeadline}
                    onChange={handleFormChange}
                  />
                </label>

                <label className="events-checkbox-label events-full">
                  <input
                    type="checkbox"
                    name="registrationRequired"
                    checked={form.registrationRequired}
                    onChange={handleFormChange}
                  />
                  Registration required for this event
                </label>
              </div>

              <div className="events-modal-footer">
                <button
                  type="button"
                  className="events-cancel-btn"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="events-primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingEvent
                      ? "Save Changes"
                      : "Create Event"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {rejectingEvent && <div className="events-modal-backdrop"><section className="events-modal" role="dialog" aria-modal="true" aria-labelledby="reject-event-title"><div className="events-modal-heading"><div><span className="events-eyebrow">APPROVAL WORKFLOW</span><h2 id="reject-event-title">Reject {rejectingEvent.title}</h2><p>Give the organizer a reason so they can revise and resubmit.</p></div><button type="button" onClick={() => setRejectingEvent(null)}>×</button></div><label className="events-rejection-label">Rejection reason<textarea minLength={5} maxLength={500} rows={5} value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} required /></label>{error && <div className="events-alert events-error">{error}</div>}<div className="events-modal-footer"><button className="events-cancel-btn" onClick={() => setRejectingEvent(null)}>Cancel</button><button className="events-primary-btn" disabled={saving || rejectionReason.trim().length < 5} onClick={() => submitRejection(rejectingEvent)}>{saving ? "Rejecting…" : "Reject event"}</button></div></section></div>}
      {viewingEvent && <div className="events-modal-backdrop" onMouseDown={() => setViewingEvent(null)}><section className="events-modal" role="dialog" aria-modal="true" aria-labelledby="view-event-title" onMouseDown={(event) => event.stopPropagation()}><div className="events-modal-heading"><div><span className={`events-status status-${viewingEvent.status}`}>{titleCase(viewingEvent.status)}</span><h2 id="view-event-title">{viewingEvent.title}</h2></div><button onClick={() => setViewingEvent(null)}>×</button></div><p>{viewingEvent.description}</p><dl className="events-detail-grid"><dt>Category</dt><dd>{titleCase(viewingEvent.category)}</dd><dt>Venue</dt><dd>{viewingEvent.venue}</dd><dt>When</dt><dd>{formatDate(viewingEvent.startDate)} {viewingEvent.startTime} – {formatDate(viewingEvent.endDate)} {viewingEvent.endTime}</dd><dt>Organizer</dt><dd>{viewingEvent.coordinator ? `${viewingEvent.coordinator.firstName} ${viewingEvent.coordinator.lastName}` : "Not assigned"}</dd><dt>Department</dt><dd>{viewingEvent.department?.name || "General"}</dd>{viewingEvent.rejectionReason && <><dt>Rejection reason</dt><dd>{viewingEvent.rejectionReason}</dd></>}</dl></section></div>}
    </div>
  );
}

export default EventsManagement;
