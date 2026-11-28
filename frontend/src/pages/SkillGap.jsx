import { useCallback, useEffect, useState } from "react";
import { BookOpenCheck, Check, Clock3, Trash2, X } from "lucide-react";
import api, { AI_REQUEST_TIMEOUT_MS } from "../services/api";
import { Button, EmptyState, PageHeading, Panel } from "../components/common";

const initialForm = { jobTitle: "", resumeText: "", jobDescription: "" };

function requestMessage(error, fallback) {
  if (error.response?.data?.message) return error.response.data.message;
  if (error.code === "ECONNABORTED") return "The request timed out. Please try again.";
  if (error.message === "Network Error") return "Could not reach the backend. Check that the server is running.";
  return fallback;
}

function SkillList({ title, skills, icon: Icon, emptyText }) {
  return (
    <div className="match-group">
      <h3><Icon size={15} />{title}</h3>
      {skills?.length ? <div className="skill-chip-list">{skills.map((skill) => <span className="skill-chip" key={skill}>{skill}</span>)}</div> : <p className="quiet-empty">{emptyText}</p>}
    </div>
  );
}

export default function SkillGap() {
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
      const response = await api.get("/skill-gap/history", { params: { limit: 20 } });
      setHistory(response.data.data.analyses);
    } catch (requestError) {
      setHistoryError(requestMessage(requestError, "Could not load skill-gap history."));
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
      const response = await api.post("/skill-gap/analyze", {
        jobTitle: form.jobTitle.trim(),
        resumeText: form.resumeText.trim(),
        jobDescription: form.jobDescription.trim(),
      }, { timeout: AI_REQUEST_TIMEOUT_MS });
      setAnalysis(response.data.data.analysis);
      await loadHistory();
    } catch (requestError) {
      setError(requestMessage(requestError, "Could not analyze the skill gap."));
    } finally {
      setLoading(false);
    }
  }

  async function openAnalysis(id) {
    setError("");
    try {
      const response = await api.get(`/skill-gap/${id}`);
      setAnalysis(response.data.data.analysis);
    } catch (requestError) {
      setError(requestMessage(requestError, "Could not load that skill-gap analysis."));
    }
  }

  async function deleteAnalysis(id) {
    setHistoryError("");
    try {
      await api.delete(`/skill-gap/${id}`);
      setHistory((items) => items.filter((item) => item._id !== id));
      setAnalysis((current) => current?._id === id ? null : current);
    } catch (requestError) {
      setHistoryError(requestMessage(requestError, "Could not delete that skill-gap analysis."));
    }
  }

  return (
    <div className="page-stack">
      <PageHeading eyebrow="SKILLS & DEVELOPMENT" title="Skill gap analyzer" description="Compare your resume with a target role and get an AI-generated learning roadmap." />
      <div className="skill-layout">
        <div className="skill-main-column">
          <Panel title="Your background" description="Paste the resume text you want compared with the job description.">
            <form className="stack-form" onSubmit={analyze}>
              <label className="field"><span>Target job title</span><input maxLength={150} value={form.jobTitle} onChange={(event) => setForm({ ...form, jobTitle: event.target.value })} placeholder="e.g. Frontend Engineer" /></label>
              <label className="field"><span>Resume text <i>*</i></span><textarea required minLength={40} maxLength={30000} rows="7" value={form.resumeText} onChange={(event) => setForm({ ...form, resumeText: event.target.value })} placeholder="Paste your resume text…" /></label>
              <label className="field"><span>Job description <i>*</i></span><textarea required minLength={40} maxLength={50000} rows="7" value={form.jobDescription} onChange={(event) => setForm({ ...form, jobDescription: event.target.value })} placeholder="Paste the target role requirements…" /></label>
              {error && <p className="form-error" role="alert">{error}</p>}
              <Button type="submit" disabled={loading}>{loading ? "Analyzing…" : "Analyze skill gap"}</Button>
            </form>
          </Panel>

          {analysis ? (
            <Panel title="Skill comparison" description={analysis.jobTitle || "Resume compared with job requirements"}>
              <div className="skill-match-summary"><span><strong>{analysis.matchingSkills.length}</strong><small>Matched</small></span><span className="summary-divider" /><span><strong>{analysis.missingSkills.length}</strong><small>To develop</small></span><span className="match-rate">{analysis.matchPercentage}% match</span></div>
              <div className="match-groups">
                <SkillList title="Matching skills" skills={analysis.matchingSkills} icon={Check} emptyText="No matching skills were found." />
                <SkillList title="Missing skills" skills={analysis.missingSkills} icon={X} emptyText="No missing skills were identified." />
                <SkillList title="Additional skills" skills={analysis.additionalSkills} icon={BookOpenCheck} emptyText="No additional skills were identified." />
                <SkillList title="Candidate skills" skills={analysis.candidateSkills} icon={Check} emptyText="No candidate skills were extracted." />
                <SkillList title="Required skills" skills={analysis.requiredSkills} icon={Clock3} emptyText="No required skills were extracted." />
              </div>
              <div className="analysis-section">
                <h3>Personalized learning roadmap</h3>
                {analysis.learningRoadmap?.length ? (
                  <div className="recommendation-list">{analysis.learningRoadmap.map((step, index) => (
                    <article className="recommendation-item" key={`${step.topic}-${index}`}><span className="recommendation-icon"><BookOpenCheck size={16} /></span><div><strong>{step.topic}</strong><p>{step.priority} priority · {step.estimatedDuration || "Duration not specified"}</p></div></article>
                  ))}</div>
                ) : <p className="quiet-empty">No learning roadmap items were returned.</p>}
              </div>
            </Panel>
          ) : (
            <div className="analysis-empty"><span className="analysis-empty-icon"><BookOpenCheck size={22} /></span><h2>Your skill comparison will appear here</h2><p>Submit your resume and a job description to see matching, missing, and additional skills.</p></div>
          )}
        </div>

        <aside className="skill-side-column">
          <Panel title="Analysis history" description="Saved to your authenticated account">
            {historyError && <p className="form-error" role="alert">{historyError}</p>}
            {historyLoading ? <div className="loading-state"><span className="loading-indicator" />Loading skill-gap history…</div> : history.length ? (
              <div className="history-list">{history.map((item) => (
                <article className="history-item" key={item._id}>
                  <button type="button" className="history-item-open" onClick={() => openAnalysis(item._id)}><span className="history-icon"><BookOpenCheck size={16} /></span><span><strong>{item.jobTitle || "Role analysis"}</strong><small>{new Date(item.createdAt).toLocaleDateString()} · {item.matchPercentage}% match</small></span></button>
                  <button type="button" className="row-action-button" onClick={() => deleteAnalysis(item._id)} aria-label={`Delete ${item.jobTitle || "skill gap"} analysis`}><Trash2 size={15} /></button>
                </article>
              ))}</div>
            ) : <EmptyState title="No analyses yet" description="Completed skill-gap analyses will appear here." />}
          </Panel>
        </aside>
      </div>
    </div>
  );
}
