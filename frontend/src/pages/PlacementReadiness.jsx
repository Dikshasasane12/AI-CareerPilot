import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import api, { AI_REQUEST_TIMEOUT_MS } from "../services/api";
import { Button, EmptyState, PageHeading, Panel } from "../components/common";

const initialForm = { targetRole: "", currentSkills: "", projects: "", problemSolvingEvidence: "", resumeText: "", interviewPractice: "", communicationEvidence: "", knowledgeLevel: "" };
function list(value) { return value.split(/[,;\n]/).map((item) => item.trim()).filter(Boolean); }
function requestMessage(error, fallback) { return error.response?.data?.message || (error.code === "ECONNABORTED" ? "The request timed out. Please try again." : fallback); }

export default function PlacementReadiness() {
  const [form, setForm] = useState(initialForm);
  const [assessment, setAssessment] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadHistory = useCallback(async () => {
    try { const response = await api.get("/placement/history", { params: { limit: 20 } }); setHistory(response.data.data.assessments); }
    catch (requestError) { setError(requestMessage(requestError, "Could not load assessment history.")); }
  }, []);
  useEffect(() => { loadHistory(); }, [loadHistory]);

  async function runAssessment(event) {
    event.preventDefault();
    setLoading(true); setError("");
    try {
      const response = await api.post("/placement/assess", {
        targetRole: form.targetRole,
        currentSkills: list(form.currentSkills),
        projects: list(form.projects),
        problemSolvingEvidence: list(form.problemSolvingEvidence),
        resumeText: form.resumeText,
        interviewPractice: list(form.interviewPractice),
        communicationEvidence: list(form.communicationEvidence),
        knowledgeLevel: form.knowledgeLevel,
      }, { timeout: AI_REQUEST_TIMEOUT_MS });
      setAssessment(response.data.data.assessment);
      await loadHistory();
    } catch (requestError) { setError(requestMessage(requestError, "Could not complete the assessment.")); }
    finally { setLoading(false); }
  }

  async function openAssessment(id) {
    try { const response = await api.get(`/placement/${id}`); setAssessment(response.data.data.assessment); }
    catch (requestError) { setError(requestMessage(requestError, "Could not open the assessment.")); }
  }
  async function deleteAssessment(id) {
    if (!window.confirm("Delete this placement assessment?")) return;
    try { await api.delete(`/placement/${id}`); setHistory((items) => items.filter((item) => item._id !== id)); if (assessment?._id === id) setAssessment(null); }
    catch (requestError) { setError(requestMessage(requestError, "Could not delete the assessment.")); }
  }

  return (
    <div className="page-stack">
      <PageHeading eyebrow="READINESS CHECK" title="Placement readiness" description="A transparent, evidence-based assessment for entry-level role preparation." />
      <div className="module-layout">
        <div className="module-main">
          <Panel title="Assessment details" description="Information already in profile fields is reused by the API where available.">
            <form className="stack-form" onSubmit={runAssessment}>
              <div className="form-grid">
                <label className="field"><span>Target entry-level role <i>*</i></span><input required maxLength={150} value={form.targetRole} onChange={(e) => setForm({ ...form, targetRole: e.target.value })} placeholder="e.g. MERN Stack Developer" /></label>
                <label className="field"><span>Knowledge level</span><select value={form.knowledgeLevel} onChange={(e) => setForm({ ...form, knowledgeLevel: e.target.value })}><option value="">Not specified</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label>
              </div>
              <label className="field"><span>Technical skills</span><textarea rows="2" value={form.currentSkills} onChange={(e) => setForm({ ...form, currentSkills: e.target.value })} placeholder="JavaScript, React, Git" /></label>
              <label className="field"><span>Projects</span><textarea rows="2" value={form.projects} onChange={(e) => setForm({ ...form, projects: e.target.value })} placeholder="Portfolio, REST API project" /></label>
              <label className="field"><span>Problem-solving evidence</span><textarea rows="2" value={form.problemSolvingEvidence} onChange={(e) => setForm({ ...form, problemSolvingEvidence: e.target.value })} placeholder="Coding challenges, debugging practice" /></label>
              <label className="field"><span>Resume or role-alignment evidence</span><textarea rows="4" value={form.resumeText} onChange={(e) => setForm({ ...form, resumeText: e.target.value })} placeholder="Paste relevant resume summary or role alignment details" /></label>
              <label className="field"><span>Interview practice</span><textarea rows="2" value={form.interviewPractice} onChange={(e) => setForm({ ...form, interviewPractice: e.target.value })} placeholder="Mock interviews, technical questions" /></label>
              <label className="field"><span>Communication evidence</span><textarea rows="2" value={form.communicationEvidence} onChange={(e) => setForm({ ...form, communicationEvidence: e.target.value })} placeholder="Presentations, project walkthroughs" /></label>
              {error && <p className="form-error" role="alert">{error}</p>}
              <Button type="submit" disabled={loading}>{loading ? "Assessing…" : "Calculate readiness"}</Button>
            </form>
          </Panel>

          {assessment ? <Panel title="Readiness result" description="This assessment supports preparation planning and is not a placement guarantee.">
            <div className="readiness-summary"><div className="score-ring"><strong>{assessment.overallScore}</strong><small>/100</small></div><div><h3>{assessment.readinessLevel}</h3><p>{assessment.explanation || "The score reflects the evidence provided in each category."}</p></div></div>
            <div className="category-grid">{assessment.categories?.map((category) => <article className="category-card" key={category.name}><div><strong>{category.name}</strong><span>{category.score}/100</span></div><div className="progress-bar"><span style={{ width: `${category.score}%` }} /></div><small>{category.evidenceStatus} · {category.contribution} weighted points</small><p>{category.explanation}</p></article>)}</div>
            {assessment.strongAreas?.length > 0 && <div className="analysis-section"><h3>Strong areas</h3><div className="skill-chip-list">{assessment.strongAreas.map((item) => <span className="skill-chip" key={item}>{item}</span>)}</div></div>}
            {assessment.improvementAreas?.length > 0 && <div className="analysis-section"><h3>Areas to improve</h3><div className="skill-chip-list">{assessment.improvementAreas.map((item) => <span className="skill-chip skill-chip-warning" key={item}>{item}</span>)}</div></div>}
            {assessment.nextActions?.length > 0 && <div className="analysis-section"><h3>Recommended next actions</h3><ul className="action-list">{assessment.nextActions.map((action) => <li key={action}>{action}</li>)}</ul></div>}
          </Panel> : <div className="analysis-empty"><h2>Your readiness result will appear here</h2><p>Complete the assessment to see evidence-backed category scores.</p></div>}
        </div>
        <aside><Panel title="Assessment history" description="Track progress over time">{history.length ? <div className="history-list">{history.map((item) => <article className="history-item" key={item._id}><button type="button" className="history-item-open" onClick={() => openAssessment(item._id)}><span><strong>{item.targetRole}</strong><small>{new Date(item.createdAt).toLocaleDateString()} · {item.overallScore}/100 · {item.readinessLevel}</small></span></button><button type="button" className="row-action-button" onClick={() => deleteAssessment(item._id)} aria-label="Delete assessment"><Trash2 size={15} /></button></article>)}</div> : <EmptyState title="No assessments yet" description="Completed assessments will appear here." />}</Panel></aside>
      </div>
    </div>
  );
}
