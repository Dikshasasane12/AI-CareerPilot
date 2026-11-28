import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock3, ExternalLink, Trash2 } from "lucide-react";
import api, { AI_REQUEST_TIMEOUT_MS } from "../services/api";
import { Button, EmptyState, PageHeading, Panel } from "../components/common";

const initialForm = {
  educationLevel: "", currentSkills: "", experienceLevel: "Fresher",
  targetRole: "", weeklyLearningHours: 5, existingProjects: "",
  preferredLearningApproach: "Project-based", currentKnowledgeLevel: "Beginner",
};

function requestMessage(error, fallback) {
  return error.response?.data?.message || (error.code === "ECONNABORTED" ? "The request timed out. Please try again." : fallback);
}

function parseList(value) {
  return value.split(/[,;\n]/).map((item) => item.trim()).filter(Boolean);
}

export default function CareerRoadmap() {
  const [form, setForm] = useState(initialForm);
  const [roadmap, setRoadmap] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadHistory = useCallback(async () => {
    try {
      const response = await api.get("/career-roadmaps/history", { params: { limit: 20 } });
      setHistory(response.data.data.roadmaps);
    } catch (requestError) { setError(requestMessage(requestError, "Could not load roadmap history.")); }
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  async function generate(event) {
    event.preventDefault();
    setLoading(true); setError("");
    try {
      const response = await api.post("/career-roadmaps/generate", {
        ...form,
        weeklyLearningHours: Number(form.weeklyLearningHours),
        currentSkills: parseList(form.currentSkills),
        existingProjects: parseList(form.existingProjects),
      }, { timeout: AI_REQUEST_TIMEOUT_MS });
      setRoadmap(response.data.data.roadmap);
      await loadHistory();
    } catch (requestError) { setError(requestMessage(requestError, "Could not generate the roadmap.")); }
    finally { setLoading(false); }
  }

  async function openRoadmap(id) {
    try {
      const response = await api.get(`/career-roadmaps/${id}`);
      setRoadmap(response.data.data.roadmap);
    } catch (requestError) { setError(requestMessage(requestError, "Could not load the roadmap.")); }
  }

  async function updateProgress() {
    if (!roadmap) return;
    try {
      const completedTasks = roadmap.weeklyTasks.filter((task) => task.completed).map((task) => task._id);
      const completedPhases = roadmap.phases.filter((phase) => phase.completed).map((phase) => phase._id);
      const response = await api.patch(`/career-roadmaps/${roadmap._id}/progress`, { completedTasks, completedPhases });
      setRoadmap(response.data.data.roadmap);
    } catch (requestError) { setError(requestMessage(requestError, "Could not update progress.")); }
  }

  async function deleteRoadmap(id) {
    if (!window.confirm("Delete this career roadmap?")) return;
    try {
      await api.delete(`/career-roadmaps/${id}`);
      setHistory((items) => items.filter((item) => item._id !== id));
      if (roadmap?._id === id) setRoadmap(null);
    } catch (requestError) { setError(requestMessage(requestError, "Could not delete the roadmap.")); }
  }

  function toggleTask(id) {
    setRoadmap((current) => ({ ...current, weeklyTasks: current.weeklyTasks.map((task) => task._id === id ? { ...task, completed: !task.completed } : task) }));
  }

  function togglePhase(id) {
    setRoadmap((current) => ({ ...current, phases: current.phases.map((phase) => phase._id === id ? { ...phase, completed: !phase.completed } : phase) }));
  }

  return (
    <div className="page-stack">
      <PageHeading eyebrow="LEARNING PLANNER" title="AI career roadmap" description="Move from your current skills to a target role with structured phases and weekly tasks." />
      <div className="module-layout">
        <div className="module-main">
          <Panel title="Your career direction" description="Tell CareerPilot where you are and where you want to go.">
            <form className="stack-form" onSubmit={generate}>
              <div className="form-grid">
                <label className="field"><span>Target job role <i>*</i></span><input required maxLength={150} value={form.targetRole} onChange={(e) => setForm({ ...form, targetRole: e.target.value })} placeholder="e.g. Frontend Developer" /></label>
                <label className="field"><span>Education level</span><input maxLength={200} value={form.educationLevel} onChange={(e) => setForm({ ...form, educationLevel: e.target.value })} placeholder="e.g. Bachelor's in Computer Science" /></label>
                <label className="field"><span>Experience level</span><select value={form.experienceLevel} onChange={(e) => setForm({ ...form, experienceLevel: e.target.value })}><option>Student</option><option>Fresher</option><option>Mid-level</option><option>Experienced</option><option>Career changer</option></select></label>
                <label className="field"><span>Knowledge level</span><select value={form.currentKnowledgeLevel} onChange={(e) => setForm({ ...form, currentKnowledgeLevel: e.target.value })}><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></label>
                <label className="field"><span>Weekly learning time</span><input type="number" min="1" max="100" value={form.weeklyLearningHours} onChange={(e) => setForm({ ...form, weeklyLearningHours: e.target.value })} /></label>
                <label className="field"><span>Learning approach</span><select value={form.preferredLearningApproach} onChange={(e) => setForm({ ...form, preferredLearningApproach: e.target.value })}><option>Project-based</option><option>Concept-first</option><option>Mixed</option><option>Interview-focused</option></select></label>
              </div>
              <label className="field"><span>Current skills</span><textarea rows="3" value={form.currentSkills} onChange={(e) => setForm({ ...form, currentSkills: e.target.value })} placeholder="JavaScript, HTML, CSS" /></label>
              <label className="field"><span>Existing projects</span><textarea rows="3" value={form.existingProjects} onChange={(e) => setForm({ ...form, existingProjects: e.target.value })} placeholder="Portfolio, to-do app, REST API" /></label>
              {error && <p className="form-error" role="alert">{error}</p>}
              <Button type="submit" disabled={loading}>{loading ? "Generating roadmap…" : "Generate my roadmap"}</Button>
            </form>
          </Panel>

          {roadmap ? (
            <Panel title={roadmap.targetRole} description={`${roadmap.progressPercent}% complete · ${roadmap.phases?.length || 0} phases · ${roadmap.weeklyTasks?.length || 0} weekly tasks`}>
              <div className="progress-bar"><span style={{ width: `${roadmap.progressPercent}%` }} /></div>
              {roadmap.currentAssessment && <div className="analysis-section"><h3>Current skill assessment</h3><p>{roadmap.currentAssessment}</p></div>}
              {roadmap.phases?.length > 0 && <div className="phase-list">{roadmap.phases.map((phase, index) => (
                <article className={`phase-card ${phase.completed ? "phase-complete" : ""}`} key={phase._id || index}>
                  <button type="button" className="phase-toggle" onClick={() => togglePhase(phase._id)} aria-label={`${phase.completed ? "Mark incomplete" : "Mark complete"}: ${phase.title}`}><CheckCircle2 size={18} /></button>
                  <div><h3>{phase.title}</h3><span className="phase-time"><Clock3 size={13} />{phase.estimatedTime || "Flexible"}</span><p>{phase.description}</p>{phase.topics?.length > 0 && <div className="skill-chip-list">{phase.topics.map((topic) => <span className="skill-chip" key={topic}>{topic}</span>)}</div>}</div>
                </article>
              ))}</div>}
              {roadmap.weeklyTasks?.length > 0 && <div className="analysis-section"><h3>Weekly learning plan</h3><div className="task-list">{roadmap.weeklyTasks.map((task) => (
                <label className={`task-row ${task.completed ? "task-complete" : ""}`} key={task._id || task.weekNumber}><input type="checkbox" checked={Boolean(task.completed)} onChange={() => toggleTask(task._id)} /><span><strong>Week {task.weekNumber}</strong><small>{task.topics?.join(", ")}</small></span></label>
              ))}</div><Button type="button" variant="secondary" onClick={updateProgress}>Save progress</Button></div>}
              {roadmap.learningResources?.length > 0 && <div className="analysis-section"><h3>Learning resources</h3><div className="resource-list">{roadmap.learningResources.map((resource, index) => (
                resource.url ? <a href={resource.url} target="_blank" rel="noreferrer" key={`${resource.title}-${index}`}><span><strong>{resource.title}</strong><small>{resource.description}</small></span><ExternalLink size={15} /></a> : <div className="resource-row" key={`${resource.title}-${index}`}><span><strong>{resource.title}</strong><small>{resource.description}</small></span></div>
              ))}</div></div>}
            </Panel>
          ) : <div className="analysis-empty"><CheckCircle2 size={22} /><h2>Your roadmap will appear here</h2><p>Generate a personalized plan to begin.</p></div>}
        </div>
        <aside><Panel title="Roadmap history" description="Saved to your account">{history.length ? <div className="history-list">{history.map((item) => (
          <article className="history-item" key={item._id}><button type="button" className="history-item-open" onClick={() => openRoadmap(item._id)}><span><strong>{item.targetRole}</strong><small>{new Date(item.createdAt).toLocaleDateString()} · {item.progressPercent}% complete</small></span></button><button type="button" className="row-action-button" onClick={() => deleteRoadmap(item._id)} aria-label="Delete roadmap"><Trash2 size={15} /></button></article>
        ))}</div> : <EmptyState title="No roadmaps yet" description="Your generated roadmaps will appear here." />}</Panel></aside>
      </div>
    </div>
  );
}
