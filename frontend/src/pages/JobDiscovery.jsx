import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  MapPin,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import api from "../services/api";
import { Button, EmptyState, PageHeading, Panel } from "../components/common";

const providerName = "JobsForce India";
const emptyFilters = {
  q: "",
  company: "",
  city: "",
  state: "",
  category: "",
  jobType: "",
  workMode: "",
  experience: "",
  provider: "",
};

function requestMessage(error, fallback) {
  return error.response?.data?.message || fallback;
}

function getProviderName(job) {
  return job.providerName || (job.provider === "jobsforce-india" ? providerName : "Job provider");
}

function getJobKey(job) {
  return `${job.provider}:${job.id}`;
}

function safeHttpUrl(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function mergeUniqueJobs(existing, incoming) {
  const seen = new Set(existing.map((job) => `${job.provider}:${job.id}`));
  return [...existing, ...incoming.filter((job) => {
    const key = `${job.provider}:${job.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  })];
}

function jobTypeLabel(value) {
  return ({
    "full-time": "Full-time",
    "part-time": "Part-time",
    internship: "Internship",
    contract: "Contract",
    temporary: "Temporary",
  })[value] || "";
}

function workModeLabel(value) {
  return ({ remote: "Remote", hybrid: "Hybrid", onsite: "On-site" })[value] || "";
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function isExpired(value) {
  if (!value) return false;
  const expiresAt = new Date(value);
  if (Number.isNaN(expiresAt.getTime())) return false;
  expiresAt.setHours(23, 59, 59, 999);
  return expiresAt.getTime() < Date.now();
}

async function fetchJobs(filters, page) {
  const params = { page, perPage: 10 };
  ["q", "city", "state", "category", "jobType", "workMode", "provider"].forEach((key) => {
    if (filters[key]?.trim()) params[key] = filters[key].trim();
  });
  if (filters.experience === "fresher") {
    params.fresher = true;
  } else if (filters.experience !== "") {
    params.experienceYears = Number(filters.experience);
  }
  const response = await api.get("/jobs", { params });
  return response.data.data;
}

async function trackApplication(job) {
  const response = await api.post("/applications/from-job", {
    provider: job.provider,
    jobId: job.id,
    confirmedApplied: true,
  });
  return {
    message: response.data.message,
    alreadyTracked: response.data.data.alreadyTracked,
  };
}

function JobCard({ job, saved, onSave, onRemove, saving }) {
  const expired = isExpired(job.validThrough);
  const location = job.locationLabel || [job.jobLocation].filter(Boolean).join("");
  const listingUrl = safeHttpUrl(job.sourceUrl);
  const applicationUrl = safeHttpUrl(job.applyUrl);
  const sourceName = getProviderName(job);
  return (
    <article className="job-discovery-card">
      <div className="job-card-topline">
        <span className="job-provider-badge"><BriefcaseBusiness size={13} />{sourceName}</span>
        {expired && <span className="job-expired-badge">Listing may have expired</span>}
      </div>
      <h3>{job.title || job.jobTitle}</h3>
      <p className="job-card-company"><Building2 size={14} />{job.companyName || "Company not listed"}</p>
      <div className="job-card-meta">
        {location && <span><MapPin size={13} />{location}</span>}
        {jobTypeLabel(job.jobType) && <span>{jobTypeLabel(job.jobType)}</span>}
        {workModeLabel(job.workMode) && <span>{workModeLabel(job.workMode)}</span>}
        {(job.experienceLabel || job.experience?.label) && <span>{job.experienceLabel || job.experience.label}</span>}
      </div>
      {(job.salaryLabel || job.postedDate || job.createdAt) && (
        <div className="job-card-footnote">
          {job.salaryLabel && <strong>{job.salaryLabel}</strong>}
          {(job.postedDate || job.createdAt) && <span><CalendarDays size={12} />Posted {formatDate(job.postedDate || job.createdAt)}</span>}
        </div>
      )}
      <p className="job-card-summary">{job.summary || "Open the listing to view details from the provider."}</p>
      {listingUrl && (
        <a className="job-source-link" href={listingUrl} target="_blank" rel="noopener noreferrer">
          View original listing at {sourceName}<ArrowUpRight size={13} />
        </a>
      )}
      <div className="job-card-actions">
        {applicationUrl && (
          <a className="button button-primary" href={applicationUrl} target="_blank" rel="noopener noreferrer">
            Apply<ArrowUpRight size={14} />
          </a>
        )}
        {onSave && (
          <Button variant="secondary" onClick={() => onSave(job)} disabled={saving}>
            {saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
            {saving ? "Saving…" : saved ? "Saved" : "Save job"}
          </Button>
        )}
        {onRemove && (
          <Button variant="secondary" onClick={() => onRemove(job)} disabled={saving}>
            <Trash2 size={14} />{saving ? "Removing…" : "Remove"}
          </Button>
        )}
        <Button onClick={() => job.onOpen(job)}><Search size={14} />View details</Button>
      </div>
    </article>
  );
}

function JobDetailsModal({ job, loading, error, onClose, onTrack, onOpenApplications }) {
  const [confirmed, setConfirmed] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [trackError, setTrackError] = useState("");
  const [trackResult, setTrackResult] = useState("");
  const [alreadyTracked, setAlreadyTracked] = useState(false);
  if (!job) return null;

  async function submitTrack() {
    setTracking(true);
    setTrackError("");
    try {
      const result = await onTrack(job);
      setTrackResult(result.message);
      setAlreadyTracked(result.alreadyTracked);
    } catch (requestError) {
      setTrackError(requestMessage(requestError, "Could not add this job to your application tracker."));
    } finally {
      setTracking(false);
    }
  }

  const expired = isExpired(job.validThrough);
  const sourceName = getProviderName(job);
  const listingUrl = safeHttpUrl(job.sourceUrl);
  const applicationUrl = safeHttpUrl(job.applyUrl);
  const sections = [
    ["Responsibilities", job.responsibilities],
    ["Qualifications", job.qualifications],
    ["Required skills", job.skills],
    ["Preferred skills", job.skillsPreferred],
    ["Benefits", job.benefits],
  ];

  return (
    <div className="modal-backdrop job-modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !tracking) onClose();
    }}>
      <section className="job-details-modal" role="dialog" aria-modal="true" aria-labelledby="job-details-title">
        <div className="job-details-header">
          <div>
            <span className="eyebrow">{sourceName} · JOB DETAILS</span>
            <h2 id="job-details-title">{job.title || job.jobTitle}</h2>
            <p>{job.companyName || "Company not listed"}{job.locationLabel || job.jobLocation ? ` · ${job.locationLabel || job.jobLocation}` : ""}</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close job details" disabled={tracking}>
            <X size={18} />
          </button>
        </div>
        {loading && <div className="loading-state"><span className="loading-indicator" />Loading full job details…</div>}
        {error && <div className="job-details-alert" role="alert">{error}</div>}
        {expired && <div className="job-details-alert" role="status">This listing is past its advertised closing date. Confirm availability on the provider site before applying.</div>}
        {!loading && (
          <div className="job-details-content">
            <div className="job-detail-facts">
              {job.jobType && <span>{jobTypeLabel(job.jobType) || job.jobType}</span>}
              {job.workMode && <span>{workModeLabel(job.workMode) || job.workMode}</span>}
              {job.experienceLabel && <span>{job.experienceLabel}</span>}
              {job.salaryLabel && <strong>{job.salaryLabel}</strong>}
              {job.postedDate && <span>Posted {formatDate(job.postedDate)}</span>}
            </div>
            <section>
              <h3>Job description</h3>
              <p className="job-description-text">{job.description || job.summary || "The provider has not supplied a description."}</p>
            </section>
            {sections.map(([title, items]) => Array.isArray(items) && items.length > 0 && (
              <section key={title}>
                <h3>{title}</h3>
                <ul>{items.map((item, index) => <li key={`${title}-${index}`}>{item}</li>)}</ul>
              </section>
            ))}
            <p className="job-source-disclaimer">
              Listings are provided by {sourceName}. Client-employer names may be confidential. CareerPilot does not submit applications.
            </p>
            <div className="job-details-actions">
              {!job.isUnavailable && applicationUrl && (
                <a className="button button-primary" href={applicationUrl} target="_blank" rel="noopener noreferrer">
                  Apply on {sourceName}<ArrowUpRight size={15} />
                </a>
              )}
              {listingUrl && (
                <a className="job-source-link" href={listingUrl} target="_blank" rel="noopener noreferrer">
                  Original listing<ArrowUpRight size={13} />
                </a>
              )}
            </div>
            {!job.isUnavailable && !applicationUrl && (
              <div className="job-details-alert" role="status">The application link could not be validated, so it is unavailable.</div>
            )}
            {!job.isUnavailable && applicationUrl && !trackResult ? (
              <div className="job-track-confirmation">
                <label>
                  <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
                  <span>I confirm that I submitted this application on the external site.</span>
                </label>
                <Button variant="secondary" disabled={!confirmed || tracking} onClick={submitTrack}>
                  {tracking ? "Adding…" : "Track as Applied"}
                </Button>
                <small>Only confirm after submitting externally. Otherwise, save this job for later.</small>
                {trackError && <p className="form-error" role="alert">{trackError}</p>}
              </div>
            ) : trackResult ? (
              <div className="inline-notice" role="status">
                <span>{trackResult}{alreadyTracked ? "" : " Your tracker status is Applied."}</span>
                <Button variant="quiet" onClick={onOpenApplications}>Open My Applications</Button>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}

export function DiscoverJobs({ onOpenApplications }) {
  const [filters, setFilters] = useState(emptyFilters);
  const [appliedFilters, setAppliedFilters] = useState(emptyFilters);
  const [catalog, setCatalog] = useState({ categories: [], providers: [] });
  const [jobs, setJobs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, hasMore: false, nextPage: null });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadMoreError, setLoadMoreError] = useState("");
  const [providerWarnings, setProviderWarnings] = useState([]);
  const [catalogError, setCatalogError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [savedIds, setSavedIds] = useState(() => new Set());
  const [savingId, setSavingId] = useState("");
  const [selectedJob, setSelectedJob] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const requestedPagesRef = useRef(new Set());
  const searchGenerationRef = useRef(0);
  const loadingMoreRef = useRef(false);

  async function loadJobs(searchFilters, page = 1, { append = false } = {}) {
    let generation = searchGenerationRef.current;
    if (append) {
      if (loadingMoreRef.current || requestedPagesRef.current.has(page)) return;
      requestedPagesRef.current.add(page);
      loadingMoreRef.current = true;
      setLoadingMore(true);
      setLoadMoreError("");
    } else {
      generation = ++searchGenerationRef.current;
      requestedPagesRef.current = new Set([page]);
      loadingMoreRef.current = false;
      setLoadingMore(false);
      setLoading(true);
      setJobs([]);
      setPagination({ page: 1, total: 0, hasMore: false, nextPage: null });
      setError("");
      setLoadMoreError("");
      setProviderWarnings([]);
    }

    try {
      const result = await fetchJobs(searchFilters, page);
      if (generation !== searchGenerationRef.current) return;
      setJobs((current) => append ? mergeUniqueJobs(current, result.jobs) : result.jobs);
      setPagination(result.pagination);
      setProviderWarnings((current) => {
        const warnings = result.providerFailures || [];
        return append
          ? [...new Map([...current, ...warnings].map((warning) => [warning.provider, warning])).values()]
          : warnings;
      });
    } catch (requestError) {
      if (generation !== searchGenerationRef.current) return;
      const message = requestMessage(requestError, "Could not load job listings.");
      if (append) {
        requestedPagesRef.current.delete(page);
        setLoadMoreError(message);
      }
      else setError(message);
    } finally {
      if (generation === searchGenerationRef.current) {
        if (append) {
          loadingMoreRef.current = false;
          setLoadingMore(false);
        } else {
          setLoading(false);
        }
      }
    }
  }

  const companyQuery = appliedFilters.company.trim().toLowerCase();
  const visibleJobs = companyQuery
    ? jobs.filter((job) => (job.companyName || "").toLowerCase().includes(companyQuery))
    : jobs;

  async function loadSavedIds() {
    try {
      const response = await api.get("/jobs/saved");
      setSavedIds(new Set(response.data.data.savedJobs.map((item) => `${item.provider}:${item.externalJobId}`)));
    } catch {
      setSaveError("Saved-job status could not be loaded. You can still try saving a listing.");
    }
  }

  useEffect(() => {
    loadJobs(emptyFilters, 1);
    loadSavedIds();
    api.get("/jobs/catalog")
      .then((response) => setCatalog(response.data.data.catalog))
      .catch((requestError) => setCatalogError(requestMessage(requestError, "Job filters are temporarily unavailable.")))
      .finally(() => setCatalogLoading(false));
  }, []);

  function updateFilter(event) {
    const { name, value } = event.target;
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function submitSearch(event) {
    event.preventDefault();
    const nextFilters = { ...filters };
    setAppliedFilters(nextFilters);
    setNotice("");
    loadJobs(nextFilters, 1);
  }

  function clearFilters() {
    setFilters(emptyFilters);
    setAppliedFilters(emptyFilters);
    setNotice("");
    loadJobs(emptyFilters, 1);
  }

  function refreshResults() {
    loadJobs(appliedFilters, 1);
    loadSavedIds();
  }

  function loadMoreJobs() {
    loadJobs(appliedFilters, pagination.nextPage || pagination.page + 1, { append: true });
  }

  async function saveJob(job) {
    setSavingId(getJobKey(job));
    setSaveError("");
    setNotice("");
    try {
      const response = await api.post("/jobs/saved", { provider: job.provider, jobId: job.id });
      setSavedIds((current) => new Set(current).add(getJobKey(job)));
      setNotice(response.data.message);
    } catch (requestError) {
      setSaveError(requestMessage(requestError, "Could not save this job."));
    } finally {
      setSavingId("");
    }
  }

  async function openDetails(job) {
    setSelectedJob(job);
    setDetailLoading(true);
    setDetailError("");
    try {
      const response = await api.get(`/jobs/${encodeURIComponent(job.id)}`);
      setSelectedJob(response.data.data.job);
    } catch (requestError) {
      setDetailError(requestMessage(requestError, "Could not load this job's full details."));
      if ([404, 410].includes(requestError.response?.status)) {
        setSelectedJob((current) => ({ ...current, isUnavailable: true }));
      }
    } finally {
      setDetailLoading(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeading eyebrow="JOB DISCOVERY · INDIA" title="Discover jobs" description="Search current listings from JobsForce India. Open the provider's listing to verify details and apply." action={<Button variant="secondary" onClick={refreshResults} disabled={loading || loadingMore}><RefreshCw size={15} />Refresh</Button>} />
      {(notice || saveError) && (
        <div className={saveError ? "job-inline-error" : "inline-notice"} role={saveError ? "alert" : "status"}>
          <span>{saveError || notice}</span>
          {saveError && <button type="button" onClick={() => setSaveError("")} aria-label="Dismiss error"><X size={14} /></button>}
        </div>
      )}
      {providerWarnings.length > 0 && (
        <div className="job-filter-help" role="status">
          Some job sources could not be reached: {providerWarnings.map((source) => source.name).join(", ")}. Other available results are still shown.
        </div>
      )}
      <Panel title="Search jobs" description="Search across India by role, location, employment type, work mode, or candidate experience.">
        <form className="job-filter-grid" onSubmit={submitSearch}>
          <label className="field job-filter-wide"><span>Job title or keywords</span><input name="q" value={filters.q} onChange={updateFilter} maxLength="200" placeholder="e.g. data analyst, React developer" /></label>
          <label className="field"><span>Company</span><input name="company" value={filters.company} onChange={updateFilter} maxLength="150" placeholder="Company name" /></label>
          <label className="field"><span>City</span><input name="city" value={filters.city} onChange={updateFilter} maxLength="80" placeholder="Mumbai, Pune, Bengaluru…" /></label>
          <label className="field"><span>State or region</span><input name="state" value={filters.state} onChange={updateFilter} maxLength="80" placeholder="Maharashtra, Karnataka…" /></label>
          <label className="field"><span>Job source</span><select name="provider" value={filters.provider} onChange={updateFilter}><option value="">All sources</option>{(catalog.providers.length ? catalog.providers : [{ id: "jobsforce-india", name: providerName }]).map((source) => <option value={source.id} key={source.id}>{source.name}</option>)}</select></label>
          <label className="field"><span>Category</span><select name="category" value={filters.category} onChange={updateFilter}><option value="">All categories</option>{catalog.categories.map((category) => <option key={category}>{category}</option>)}</select></label>
          <label className="field"><span>Employment type</span><select name="jobType" value={filters.jobType} onChange={updateFilter}><option value="">Any type</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="internship">Internship</option><option value="contract">Contract</option><option value="temporary">Temporary</option></select></label>
          <label className="field"><span>Work mode</span><select name="workMode" value={filters.workMode} onChange={updateFilter}><option value="">Any work mode</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option></select></label>
          <label className="field"><span>Candidate experience</span><select name="experience" value={filters.experience} onChange={updateFilter}><option value="">Any experience</option><option value="fresher">Fresher / entry-level</option><option value="0">0 years</option><option value="1">1 year</option><option value="2">2 years</option><option value="3">3 years</option><option value="5">5 years</option><option value="10">10 years</option></select></label>
          <div className="job-filter-actions">
            <Button type="submit" disabled={loading || loadingMore}><Search size={15} />{loading ? "Searching…" : "Search jobs"}</Button>
            <Button type="button" variant="secondary" onClick={clearFilters} disabled={loading || loadingMore}>Clear filters</Button>
          </div>
        </form>
        {catalogLoading && <p className="job-filter-help">Loading available job categories…</p>}
        {catalogError && <p className="job-filter-help" role="status">{catalogError}</p>}
        {appliedFilters.company && <p className="job-filter-help">Company matching applies to loaded results. Use Load more to check later listings.</p>}
      </Panel>

      <Panel title="Open listings" description={`${pagination.total} matching listing${pagination.total === 1 ? "" : "s"} · Source: ${appliedFilters.provider ? providerName : "All sources"}`} action={<span className="count-pill">{pagination.total} listings</span>}>
        {loading && jobs.length === 0 ? (
          <div className="job-card-grid" aria-label="Loading jobs">
            {[0, 1, 2].map((item) => <div className="job-card-skeleton" key={item}><span /><span /><span /><span /></div>)}
          </div>
        ) : error && jobs.length === 0 ? (
          <div className="error-state" role="alert"><strong>Could not load jobs</strong><p>{error}</p><Button variant="secondary" onClick={() => loadJobs(appliedFilters, 1)}>Try again</Button></div>
        ) : visibleJobs.length === 0 ? (
          <EmptyState
            title={companyQuery ? "No matching companies in loaded listings" : "No jobs found"}
            description={companyQuery && pagination.hasMore
              ? "Load more listings to check for additional company matches, or change the company filter."
              : "Try a broader keyword or remove one or more filters. Results are live provider listings, not sample data."}
          />
        ) : (
          <div className="job-card-grid">
            {visibleJobs.map((job) => (
              <JobCard
                key={getJobKey(job)}
                job={{ ...job, onOpen: openDetails }}
                saved={savedIds.has(getJobKey(job))}
                saving={savingId === getJobKey(job)}
                onSave={saveJob}
              />
            ))}
          </div>
        )}
        {loadMoreError && <div className="job-inline-error" role="alert"><span>{loadMoreError}</span><Button variant="secondary" onClick={loadMoreJobs}>Try again</Button></div>}
        {pagination.hasMore ? (
          <div className="job-pagination">
            <span>{jobs.length} loaded · {pagination.total} source listings</span>
            <Button variant="secondary" disabled={loading || loadingMore} onClick={loadMoreJobs}>{loadingMore ? "Loading more…" : "Load more jobs"}</Button>
          </div>
        ) : !loading && jobs.length > 0 ? (
          <div className="job-pagination"><span>All available listings loaded</span></div>
        ) : null}
      </Panel>
      <JobDetailsModal
        job={selectedJob}
        loading={detailLoading}
        error={detailError}
        onClose={() => setSelectedJob(null)}
        onTrack={trackApplication}
        onOpenApplications={onOpenApplications}
      />
    </div>
  );
}

function savedJobAsListing(savedJob) {
  return {
    id: savedJob.externalJobId,
    provider: savedJob.provider,
    title: savedJob.jobTitle,
    companyName: savedJob.companyName,
    locationLabel: savedJob.jobLocation,
    jobType: savedJob.jobType,
    workMode: savedJob.workMode,
    experienceLabel: savedJob.experienceLabel,
    salaryLabel: savedJob.salaryLabel,
    summary: savedJob.summary,
    sourceUrl: savedJob.sourceUrl,
    applyUrl: savedJob.applyUrl,
    postedDate: savedJob.postedDate,
    validThrough: savedJob.validThrough,
  };
}

export function SavedJobs({ onOpenApplications }) {
  const [savedJobs, setSavedJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [removingId, setRemovingId] = useState("");
  const [selectedJob, setSelectedJob] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  async function loadSavedJobs() {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/jobs/saved");
      setSavedJobs(response.data.data.savedJobs);
    } catch (requestError) {
      setError(requestMessage(requestError, "Could not load saved jobs."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSavedJobs();
  }, []);

  async function removeSavedJob(job) {
    setRemovingId(job._id);
    setError("");
    try {
      await api.delete(`/jobs/saved/${job._id}`);
      setSavedJobs((current) => current.filter((item) => item._id !== job._id));
      setNotice("Job removed from Saved Jobs.");
    } catch (requestError) {
      setError(requestMessage(requestError, "Could not remove this saved job."));
    } finally {
      setRemovingId("");
    }
  }

  async function openDetails(savedJob) {
    const listing = savedJobAsListing(savedJob);
    setSelectedJob(listing);
    setDetailLoading(true);
    setDetailError("");
    try {
      const response = await api.get(`/jobs/${encodeURIComponent(savedJob.externalJobId)}`);
      setSelectedJob(response.data.data.job);
    } catch (requestError) {
      setDetailError(requestMessage(requestError, "The original listing could not be retrieved."));
      if ([404, 410].includes(requestError.response?.status)) {
        setSelectedJob((current) => ({ ...current, isUnavailable: true }));
      }
    } finally {
      setDetailLoading(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeading eyebrow="YOUR JOB SEARCH" title="Saved jobs" description="Review bookmarked opportunities and open their current provider listings." action={<Button variant="secondary" onClick={loadSavedJobs} disabled={loading}><RefreshCw size={15} />Refresh</Button>} />
      {notice && <div className="inline-notice" role="status">{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss"><X size={14} /></button></div>}
      {error && !loading && <div className="job-inline-error" role="alert"><span>{error}</span><Button variant="secondary" onClick={loadSavedJobs}>Try again</Button></div>}
      <Panel title="Bookmarked listings" description="Saved job details are a small snapshot. Check the source listing for current availability.">
        {loading ? <div className="loading-state"><span className="loading-indicator" />Loading saved jobs…</div> : savedJobs.length === 0 ? (
          <EmptyState title="No saved jobs yet" description="Use Save job in Discover Jobs to bookmark an opportunity." />
        ) : (
          <div className="job-card-grid">
            {savedJobs.map((savedJob) => (
              <JobCard
                key={savedJob._id}
                job={{ ...savedJobAsListing(savedJob), onOpen: () => openDetails(savedJob) }}
                saved
                saving={removingId === savedJob._id}
                onRemove={() => removeSavedJob(savedJob)}
              />
            ))}
          </div>
        )}
      </Panel>
      <JobDetailsModal
        job={selectedJob}
        loading={detailLoading}
        error={detailError}
        onClose={() => setSelectedJob(null)}
        onTrack={trackApplication}
        onOpenApplications={onOpenApplications}
      />
    </div>
  );
}
