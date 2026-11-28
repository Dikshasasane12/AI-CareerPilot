import { useCallback, useEffect, useState } from "react";
import { BriefcaseBusiness, Check, FileSearch, ScanSearch, Trash2 } from "lucide-react";
import api, { AI_REQUEST_TIMEOUT_MS } from "../services/api";
import { Button, EmptyState, PageHeading, Panel } from "../components/common";

const initialForm = { jobTitle: "", companyName: "", jobDescription: "" };

function requestMessage(error, fallback) {
  if (error.response?.data?.message) return error.response.data.message;
  if (error.code === "ECONNABORTED") return "The request timed out. Please try again.";
  if (error.message === "Network Error") return "Could not reach the backend. Check that the server is running.";
  return fallback;
}

export default function JobAnalyzer() {
  const [form, setForm] = useState(initialForm);
  const [analysis, setAnalysis] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState("");

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const response = await api.get("/job-analysis", { params: { limit: 20 } });
      setHistory(response.data.data.analyses);
    } catch (requestError) {
      setHistoryError(requestMessage(requestError, "Could not load job analysis history."));
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  async function analyze(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await api.post("/job-analysis/analyze", {
        jobTitle: form.jobTitle.trim(),
        companyName: form.companyName.trim(),
        jobDescription: form.jobDescription.trim(),
      }, { timeout: AI_REQUEST_TIMEOUT_MS });
      setAnalysis(response.data.data.analysis);
      await loadHistory();
    } catch (requestError) {
      setError(requestMessage(requestError, "Could not analyze this job description."));
    } finally {
      setLoading(false);
    }
  }

  async function openAnalysis(id) {
    setError("");
    try {
      const response = await api.get(`/job-analysis/${id}`);
      setAnalysis(response.data.data.analysis);
    } catch (requestError) {
      setError(requestMessage(requestError, "Could not load that job analysis."));
    }
  }

  async function deleteAnalysis(id) {
    setHistoryError("");
    try {
      await api.delete(`/job-analysis/${id}`);
      setHistory((items) => items.filter((item) => item._id !== id));
      setAnalysis((current) => current?._id === id ? null : current);
    } catch (requestError) {
      setHistoryError(requestMessage(requestError, "Could not delete that job analysis."));
    }
  }

  return (
    <div className="page-stack">
      <PageHeading eyebrow="ROLE RESEARCH" title="AI Job Analyzer" description="Use Gemini to break down a job description into its skills, responsibilities, and experience requirements." />
      <div className="analyzer-layout">
        <Panel title="Job details" description="Your description is analyzed by the authenticated backend." className="analyzer-form-panel">
          <form onSubmit={analyze} className="stack-form">
            <label className="field"><span>Job title <i>*</i></span><input required maxLength={150} value={form.jobTitle} onChange={(event) => setForm({ ...form, jobTitle: event.target.value })} placeholder="e.g. Frontend Engineer" /></label>
            <label className="field"><span>Company</span><input maxLength={150} value={form.companyName} onChange={(event) => setForm({ ...form, companyName: event.target.value })} placeholder="e.g. Northstar Labs" /></label>
            <label className="field"><span>Job description <i>*</i></span><textarea required minLength={40} maxLength={50000} rows="9" value={form.jobDescription} onChange={(event) => setForm({ ...form, jobDescription: event.target.value })} placeholder="Paste the role description, responsibilities, and qualifications…" /></label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="disclaimer-box"><FileSearch size={16} /><span>Analysis is generated from your job description and saved to your account.</span></div>
            <Button type="submit" disabled={loading}><ScanSearch size={16} />{loading ? "Analyzing…" : "Analyze job description"}</Button>
          </form>
        </Panel>

        <div className="analyzer-results">
          {analysis ? (
            <Panel title="Job analysis" description={`${analysis.jobTitle}${analysis.companyName ? ` · ${analysis.companyName}` : ""}`}>
              <div className="analysis-summary"><span className="analysis-summary-icon"><BriefcaseBusiness size={19} /></span><div><strong>Role at a glance</strong><p>{analysis.summary || "No summary was returned."}</p></div></div>
              <div className="analysis-section"><h3>Required skills</h3>{analysis.requiredSkills?.length ? <div className="skill-chip-list">{analysis.requiredSkills.map((skill) => <span className="skill-chip" key={skill}>{skill}</span>)}</div> : <p className="quiet-empty">No skills were extracted.</p>}</div>
              <div className="analysis-section"><h3>Responsibilities</h3>{analysis.responsibilities?.length ? <ul className="analysis-list">{analysis.responsibilities.map((item, index) => <li key={`${index}-${item}`}><Check size={15} />{item}</li>)}</ul> : <p className="quiet-empty">No responsibilities were extracted.</p>}</div>
              <div className="analysis-section"><h3>Experience requirements</h3><p className="experience-note">{analysis.experienceRequirements || "No specific experience requirements were identified."}</p></div>
              {analysis.importantKeywords?.length > 0 && <div className="analysis-section"><h3>Important keywords</h3><div className="skill-chip-list">{analysis.importantKeywords.map((keyword) => <span className="skill-chip" key={keyword}>{keyword}</span>)}</div></div>}
            </Panel>
          ) : (
            <div className="analysis-empty"><span className="analysis-empty-icon"><ScanSearch size={22} /></span><h2>Your role breakdown will appear here</h2><p>Submit a job description to see the real AI-generated analysis.</p></div>
          )}
          <Panel title="Recent analyses" description="Saved job descriptions from your account">
            {historyError && <p className="form-error" role="alert">{historyError}</p>}
            {historyLoading ? <div className="loading-state"><span className="loading-indicator" />Loading analysis history…</div> : history.length ? (
              <div className="saved-analysis-list">{history.map((item) => (
                <div className="saved-analysis-item" key={item._id}>
                  <button type="button" className="saved-analysis-open" onClick={() => openAnalysis(item._id)}><span className="saved-analysis-icon"><BriefcaseBusiness size={16} /></span><span><strong>{item.jobTitle}</strong><small>{item.companyName || "Company not specified"}</small></span></button>
                  <button type="button" className="row-action-button" onClick={() => deleteAnalysis(item._id)} aria-label={`Delete ${item.jobTitle} analysis`}><Trash2 size={15} /></button>
                </div>
              ))}</div>
            ) : <EmptyState title="No saved analyses" description="Completed job analyses will appear here." />}
          </Panel>
        </div>
      </div>
    </div>
  );
}
