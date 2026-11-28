import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck, Trash2 } from "lucide-react";
import api, { AI_REQUEST_TIMEOUT_MS } from "../services/api";
import { Button, EmptyState, PageHeading, Panel } from "../components/common";

const initialForm = { areasOfInterest: "", currentSkills: "", educationLevel: "", experienceLevel: "", preferredTechnologies: "", careerGoals: "", areasToExplore: "" };
function list(value) { return value.split(/[,;\n]/).map((item) => item.trim()).filter(Boolean); }
function requestMessage(error, fallback) { return error.response?.data?.message || (error.code === "ECONNABORTED" ? "The request timed out. Please try again." : fallback); }

export default function CareerDiscovery() {
  const [form, setForm] = useState(initialForm);
  const [careers, setCareers] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [saved, setSaved] = useState([]);
  const [comparison, setComparison] = useState(null);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.get("/career-discovery/careers"), api.get("/career-discovery/saved")])
      .then(([careerResponse, savedResponse]) => {
        setCareers(careerResponse.data.data.careers);
        setSaved(savedResponse.data.data.saved);
      })
      .catch((requestError) => setError(requestMessage(requestError, "Could not load career discovery data.")));
  }, []);

  async function recommend(event) {
    event.preventDefault();
    setLoading(true); setError("");
    try {
      const response = await api.post("/career-discovery/recommend", {
        areasOfInterest: list(form.areasOfInterest),
        currentSkills: list(form.currentSkills),
        educationLevel: form.educationLevel,
        experienceLevel: form.experienceLevel,
        preferredTechnologies: list(form.preferredTechnologies),
        careerGoals: form.careerGoals,
        areasToExplore: list(form.areasToExplore),
      }, { timeout: AI_REQUEST_TIMEOUT_MS });
      setRecommendations(response.data.data.recommendations);
    } catch (requestError) { setError(requestMessage(requestError, "Could not generate recommendations.")); }
    finally { setLoading(false); }
  }

  async function saveCareer(career) {
    try {
      const response = await api.post("/career-discovery/saved", { careerSlug: career.slug, matchScore: career.matchScore });
      setSaved((items) => [response.data.data.saved, ...items.filter((item) => item.careerSlug !== career.slug)]);
    } catch (requestError) { setError(requestMessage(requestError, "Could not save this career path.")); }
  }

  async function removeSaved(id) {
    if (!window.confirm("Remove this saved career path?")) return;
    try { await api.delete(`/career-discovery/saved/${id}`); setSaved((items) => items.filter((item) => item._id !== id)); }
    catch (requestError) { setError(requestMessage(requestError, "Could not remove this career path.")); }
  }

  function toggleSelected(slug) {
    setSelected((items) => items.includes(slug) ? items.filter((item) => item !== slug) : items.length < 2 ? [...items, slug] : [items[1], slug]);
  }

  async function compareCareers() {
    if (selected.length !== 2) return;
    setError("");
    try {
      const response = await api.get(`/career-discovery/compare/${selected[0]}/${selected[1]}`, { timeout: AI_REQUEST_TIMEOUT_MS });
      setComparison(response.data.data);
    } catch (requestError) { setError(requestMessage(requestError, "Could not compare these careers.")); }
  }

  const savedSlugs = new Set(saved.map((item) => item.careerSlug));

  return (
    <div className="page-stack">
      <PageHeading eyebrow="CAREER EXPLORATION" title="Career path discovery" description="Explore technology roles using a deterministic skill match and clear, explainable results." />
      <div className="module-layout">
        <div className="module-main">
          <Panel title="Discover suitable careers" description="Profile values are reused where available.">
            <form className="stack-form" onSubmit={recommend}>
              <div className="form-grid">
                <label className="field"><span>Education level</span><input value={form.educationLevel} onChange={(e) => setForm({ ...form, educationLevel: e.target.value })} placeholder="e.g. Bachelor's degree" /></label>
                <label className="field"><span>Experience level</span><select value={form.experienceLevel} onChange={(e) => setForm({ ...form, experienceLevel: e.target.value })}><option value="">Not specified</option><option>Student</option><option>Fresher</option><option>Mid-level</option><option>Experienced</option><option>Career changer</option></select></label>
              </div>
              <label className="field"><span>Areas of interest</span><input value={form.areasOfInterest} onChange={(e) => setForm({ ...form, areasOfInterest: e.target.value })} placeholder="Web development, data, security" /></label>
              <label className="field"><span>Current technical skills</span><textarea rows="2" value={form.currentSkills} onChange={(e) => setForm({ ...form, currentSkills: e.target.value })} placeholder="JavaScript, SQL, Git" /></label>
              <label className="field"><span>Preferred technologies</span><input value={form.preferredTechnologies} onChange={(e) => setForm({ ...form, preferredTechnologies: e.target.value })} placeholder="React, Python, AWS" /></label>
              <label className="field"><span>Career goals</span><textarea rows="2" value={form.careerGoals} onChange={(e) => setForm({ ...form, careerGoals: e.target.value })} placeholder="Build products, work with data, enter cloud engineering" /></label>
              <label className="field"><span>Areas you want to explore</span><input value={form.areasToExplore} onChange={(e) => setForm({ ...form, areasToExplore: e.target.value })} placeholder="Machine learning, DevOps" /></label>
              {error && <p className="form-error" role="alert">{error}</p>}
              <Button type="submit" disabled={loading}>{loading ? "Ranking careers…" : "Discover career paths"}</Button>
            </form>
          </Panel>

          {recommendations.length > 0 && <Panel title="Recommended career paths" description="Select up to two careers to compare them." action={<Button variant="secondary" disabled={selected.length !== 2} onClick={compareCareers}>Compare selected</Button>}>
            <div className="career-card-grid">{recommendations.map((career) => <article className={`career-card ${selected.includes(career.slug) ? "career-selected" : ""}`} key={career.slug}>
              <div className="career-card-heading"><div><h3>{career.title}</h3><span>{career.matchScore}% match</span></div><button type="button" className="icon-button" onClick={() => saveCareer(career)} aria-label={`Save ${career.title}`}>{savedSlugs.has(career.slug) ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}</button></div>
              <p>{career.description}</p>
              {career.why && <p className="career-explanation">{career.why}</p>}
              <div className="match-groups"><div className="match-group"><h3>Matching skills</h3><div className="skill-chip-list">{career.matchedSkills?.length ? career.matchedSkills.map((skill) => <span className="skill-chip" key={skill}>{skill}</span>) : <p className="quiet-empty">No matching required skills identified.</p>}</div></div><div className="match-group"><h3>Skills to learn</h3><div className="skill-chip-list">{career.missingSkills?.slice(0, 8).map((skill) => <span className="skill-chip skill-chip-warning" key={skill}>{skill}</span>)}</div></div></div>
              {career.projectIdeas?.length > 0 && <div className="analysis-section"><h3>Suggested projects</h3><ul className="action-list">{career.projectIdeas.slice(0, 3).map((project) => <li key={project}>{project}</li>)}</ul></div>}
              <button type="button" className={`button ${selected.includes(career.slug) ? "button-primary" : "button-secondary"} compare-toggle`} onClick={() => toggleSelected(career.slug)}>{selected.includes(career.slug) ? "Selected" : "Select to compare"}</button>
            </article>)}</div>
          </Panel>}

          {comparison && <Panel title={`${comparison.first.title} vs ${comparison.second.title}`} description="Skill, technology and learning comparison">
            {comparison.explanation?.summary && <p>{comparison.explanation.summary}</p>}
            <div className="category-grid"><article className="category-card"><h3>{comparison.first.title}</h3><p>{comparison.first.requiredSkills.join(", ")}</p><small>{comparison.first.technologies.join(", ")}</small></article><article className="category-card"><h3>{comparison.second.title}</h3><p>{comparison.second.requiredSkills.join(", ")}</p><small>{comparison.second.technologies.join(", ")}</small></article></div>
            <div className="analysis-section"><h3>Shared skills</h3><div className="skill-chip-list">{comparison.sharedSkills?.map((skill) => <span className="skill-chip" key={skill}>{skill}</span>)}</div></div>
          </Panel>}

          {recommendations.length === 0 && <div className="analysis-empty"><h2>Explore career options</h2><p>Use your interests and skills to rank suitable technology roles.</p></div>}
        </div>
        <aside><Panel title="Saved career paths" description="Your authenticated shortlist">{saved.length ? <div className="history-list">{saved.map((item) => <article className="history-item" key={item._id}><div className="saved-career-copy"><strong>{item.careerTitle}</strong><small>{item.matchScore}% match</small></div><button type="button" className="row-action-button" onClick={() => removeSaved(item._id)} aria-label={`Remove ${item.careerTitle}`}><Trash2 size={15} /></button></article>)}</div> : <EmptyState title="No saved careers" description="Save careers from your recommendations." />}</Panel></aside>
      </div>
    </div>
  );
}
