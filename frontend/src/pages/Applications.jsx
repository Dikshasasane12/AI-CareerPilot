import { useEffect, useMemo, useState } from "react";
import { Bookmark, BriefcaseBusiness, Compass, FileStack, Filter, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import api from "../services/api";
import { Button, EmptyState, PageHeading, Panel, StatusBadge } from "../components/common";
import { DiscoverJobs, SavedJobs } from "./JobDiscovery";

const statuses = ["Applied", "Screening", "Interview", "Offer", "Rejected"];
const jobTypes = ["Full-time", "Part-time", "Contract", "Internship", "Temporary", "Remote", "Hybrid", "On-site"];
const emptyForm = { companyName: "", jobTitle: "", jobDescription: "", jobLocation: "", jobType: "Full-time", applicationDate: new Date().toISOString().slice(0, 10), status: "Applied", jobUrl: "", salary: "", notes: "", interviewDate: "" };

function formatDate(date) {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(date));
}

function MyApplications() {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sort, setSort] = useState("newest");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [editLoading, setEditLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteId, setDeleteId] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");

  async function loadApplications() {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/applications", {
        params: { search: query || undefined, status: statusFilter !== "All" ? statusFilter : undefined, sort, limit: 100 },
      });
      setApplications(response.data.data.applications);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load applications.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(loadApplications, 250);
    return () => window.clearTimeout(timer);
  }, [query, statusFilter, sort]);

  const summary = useMemo(() => ({
    total: applications.length,
    active: applications.filter((item) => ["Applied", "Screening", "Interview"].includes(item.status)).length,
    interviews: applications.filter((item) => item.status === "Interview").length,
  }), [applications]);

  function openCreate() {
    setEditingId("");
    setForm(emptyForm);
    setError("");
    setShowForm(true);
  }

  async function openEdit(application) {
    setError("");
    setEditLoading(true);
    try {
      const response = await api.get(`/applications/${application._id}`);
      const selected = response.data.data.application;
      setEditingId(selected._id);
      setForm({
        companyName: selected.companyName || "",
        jobTitle: selected.jobTitle || "",
        jobDescription: selected.jobDescription || "",
        jobLocation: selected.jobLocation || "",
        jobType: selected.jobType || "Full-time",
        applicationDate: selected.applicationDate ? new Date(selected.applicationDate).toISOString().slice(0, 10) : "",
        status: selected.status || "Applied",
        jobUrl: selected.jobUrl || "",
        salary: selected.salary || "",
        notes: selected.notes || "",
        interviewDate: selected.interviewDate ? new Date(selected.interviewDate).toISOString().slice(0, 10) : "",
      });
      setShowForm(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load this application.");
    } finally {
      setEditLoading(false);
    }
  }

  async function submitApplication(event) {
    event.preventDefault();
    setError("");
    if (!form.companyName.trim() || !form.jobTitle.trim() || !form.applicationDate) {
      setError("Company, job title, and application date are required.");
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await api.patch(`/applications/${editingId}`, form);
        setNotice("Application updated.");
      } else {
        await api.post("/applications", form);
        setNotice("Application added.");
      }
      setShowForm(false);
      setEditingId("");
      setForm(emptyForm);
      await loadApplications();
      window.setTimeout(() => setNotice(""), 3000);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not save the application.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteApplication() {
    setDeleting(true);
    try {
      await api.delete(`/applications/${deleteId}`);
      setDeleteId("");
      setNotice("Application deleted.");
      await loadApplications();
      window.setTimeout(() => setNotice(""), 3000);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not delete the application.");
      setDeleteId("");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeading eyebrow="YOUR JOB SEARCH" title="Job applications" description="Track opportunities, follow-ups, interviews, and results." action={<Button onClick={openCreate}><Plus size={16} />Add application</Button>} />
      {notice && <div className="inline-notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15} /></button></div>}
      {error && !showForm && <p className="form-error" role="alert">{error}</p>}
      <section className="application-summary">
        <div><span className="summary-icon"><BriefcaseBusiness size={18} /></span><span><strong>{summary.total}</strong><small>Total applications</small></span></div>
        <div><span className="summary-icon summary-icon-green"><Filter size={18} /></span><span><strong>{summary.active}</strong><small>In progress</small></span></div>
        <div><span className="summary-icon summary-icon-amber"><Search size={18} /></span><span><strong>{summary.interviews}</strong><small>Interviews</small></span></div>
      </section>
      {showForm && (
        <Panel title={editingId ? "Edit application" : "Add application"} description="Save the details that keep your job search organized." className="form-panel">
          <form onSubmit={submitApplication} className="application-form">
            <label className="field"><span>Company name <i>*</i></span><input value={form.companyName} onChange={(event) => setForm({ ...form, companyName: event.target.value })} placeholder="Northstar Labs" /></label>
            <label className="field"><span>Job title <i>*</i></span><input value={form.jobTitle} onChange={(event) => setForm({ ...form, jobTitle: event.target.value })} placeholder="Frontend Engineer" /></label>
            <label className="field"><span>Application date <i>*</i></span><input type="date" value={form.applicationDate} onChange={(event) => setForm({ ...form, applicationDate: event.target.value })} /></label>
            <label className="field"><span>Interview date</span><input type="date" value={form.interviewDate} onChange={(event) => setForm({ ...form, interviewDate: event.target.value })} /></label>
            <label className="field"><span>Status</span><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{statuses.map((status) => <option key={status}>{status}</option>)}</select></label>
            <label className="field"><span>Job type</span><select value={form.jobType} onChange={(event) => setForm({ ...form, jobType: event.target.value })}>{jobTypes.map((type) => <option key={type}>{type}</option>)}</select></label>
            <label className="field"><span>Location</span><input value={form.jobLocation} onChange={(event) => setForm({ ...form, jobLocation: event.target.value })} placeholder="Remote or city" /></label>
            <label className="field"><span>Salary</span><input value={form.salary} onChange={(event) => setForm({ ...form, salary: event.target.value })} placeholder="e.g. ₹6–8 LPA" /></label>
            <label className="field"><span>Job URL</span><input type="url" value={form.jobUrl} onChange={(event) => setForm({ ...form, jobUrl: event.target.value })} placeholder="https://…" /></label>
            <label className="field field-full"><span>Notes</span><textarea rows="3" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Contacts, follow-ups, or interview details…" /></label>
            {error && <p className="form-error field-full" role="alert">{error}</p>}
            <div className="form-actions field-full"><Button type="button" variant="secondary" onClick={() => setShowForm(false)} disabled={saving}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? "Saving…" : editingId ? "Save changes" : "Add application"}</Button></div>
          </form>
        </Panel>
      )}
      <Panel title="All applications" description="Search, filter, and sort your opportunities.">
        <div className="table-toolbar">
          <label className="table-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search company or job title…" />{query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={14} /></button>}</label>
          <div className="application-toolbar-actions"><select className="toolbar-select" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter status"><option>All</option>{statuses.map((status) => <option key={status}>{status}</option>)}</select><select className="toolbar-select" value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort applications"><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></div>
        </div>
        {loading ? <div className="loading-state"><span className="loading-indicator" />Loading applications…</div> : error ? <div className="error-state" role="alert"><strong>Could not load applications</strong><p>{error}</p><Button variant="secondary" onClick={loadApplications}>Try again</Button></div> : applications.length === 0 ? <EmptyState title="No applications found" description={query || statusFilter !== "All" ? "Try changing the search or status filter." : "Add your first application to start tracking your job search."} /> : (
          <div className="table-scroll"><table className="applications-table"><thead><tr><th>Company / role</th><th>Applied</th><th>Status</th><th>Interview</th><th>Location</th><th>Actions</th></tr></thead><tbody>{applications.map((application) => (<tr key={application._id}><td><div className="company-cell"><span className="company-monogram">{application.companyName.slice(0, 1).toUpperCase()}</span><span><strong>{application.companyName}</strong><small>{application.jobTitle}</small></span></div></td><td>{formatDate(application.applicationDate)}</td><td><StatusBadge status={application.status} /></td><td>{formatDate(application.interviewDate)}</td><td>{application.jobLocation || "—"}</td><td><div className="row-actions"><button type="button" onClick={() => openEdit(application)} disabled={editLoading} aria-label={`Edit ${application.companyName}`}><Pencil size={14} /></button><button type="button" onClick={() => setDeleteId(application._id)} aria-label={`Delete ${application.companyName}`}><Trash2 size={14} /></button></div></td></tr>))}</tbody></table></div>
        )}
      </Panel>
      {deleteId && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleting) setDeleteId(""); }}><div className="confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-title"><h2 id="delete-title">Delete this application?</h2><p>This removes the application from your workspace. This action cannot be undone.</p><div className="form-actions"><Button variant="secondary" onClick={() => setDeleteId("")} disabled={deleting}>Cancel</Button><Button variant="danger" onClick={deleteApplication} disabled={deleting}><Trash2 size={15} />{deleting ? "Deleting…" : "Delete"}</Button></div></div></div>}
    </div>
  );
}

const applicationSections = [
  { id: "discover", label: "Discover Jobs", icon: Compass },
  { id: "saved", label: "Saved Jobs", icon: Bookmark },
  { id: "applications", label: "My Applications", icon: FileStack },
];

export default function Applications() {
  const [section, setSection] = useState("discover");

  return (
    <div className="page-stack job-applications-module">
      <div className="job-module-tabs" role="tablist" aria-label="Job applications sections">
        {applicationSections.map(({ id, label, icon: Icon }) => (
          <button
            type="button"
            key={id}
            id={`job-tab-${id}`}
            role="tab"
            aria-selected={section === id}
            aria-controls={`job-panel-${id}`}
            className={section === id ? "job-module-tab job-module-tab-active" : "job-module-tab"}
            onClick={() => setSection(id)}
          >
            <Icon size={16} />{label}
          </button>
        ))}
      </div>
      <section
        id={`job-panel-${section}`}
        role="tabpanel"
        aria-labelledby={`job-tab-${section}`}
        tabIndex={0}
      >
        {section === "discover" && <DiscoverJobs onOpenApplications={() => setSection("applications")} />}
        {section === "saved" && <SavedJobs onOpenApplications={() => setSection("applications")} />}
        {section === "applications" && <MyApplications />}
      </section>
    </div>
  );
}
