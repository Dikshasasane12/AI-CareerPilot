import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  MessageSquareText,
  Sparkles,
  Trash2,
  Video,
} from "lucide-react";
import api, { AI_REQUEST_TIMEOUT_MS } from "../services/api";
import { Button, EmptyState, PageHeading, Panel } from "../components/common";
import LiveInterview from "./LiveInterview";

function requestMessage(error, fallback) {
  if (error.response?.data?.message) return error.response.data.message;
  if (error.code === "ECONNABORTED") return "The request timed out. Please try again.";
  if (error.message === "Network Error") return "Could not reach the backend. Check that the server is running.";
  return fallback;
}

function dateLabel(date) {
  return date ? new Date(date).toLocaleDateString() : "";
}

function FeedbackList({ title, items }) {
  if (!items?.length) return null;
  return <div className="feedback-list"><strong>{title}</strong><ul>{items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></div>;
}

export default function InterviewCoach() {
  const [mode, setMode] = useState("practice");
  const [jobRole, setJobRole] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("Mid-level");
  const [interviewType, setInterviewType] = useState("Mixed");
  const [questionCount, setQuestionCount] = useState(5);
  const [session, setSession] = useState(null);
  const [liveSession, setLiveSession] = useState(null);
  const [activeQuestion, setActiveQuestion] = useState(0);
  const [draftAnswers, setDraftAnswers] = useState({});
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState("");

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const response = await api.get("/interviews/history", { params: { limit: 20 } });
      setHistory(response.data.data.sessions);
    } catch (requestError) {
      setHistoryError(requestMessage(requestError, "Could not load interview history."));
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  async function generateSession(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await api.post("/interviews/generate", {
        jobRole: jobRole.trim(),
        experienceLevel,
        interviewType,
        questionCount: Number(questionCount),
      }, { timeout: AI_REQUEST_TIMEOUT_MS });
      const generated = response.data.data.session;
      setSession(generated);
      setActiveQuestion(0);
      setDraftAnswers({});
      await loadHistory();
    } catch (requestError) {
      setError(requestMessage(requestError, "Could not generate interview questions."));
    } finally {
      setLoading(false);
    }
  }

  async function openSession(id) {
    setError("");
    try {
      const response = await api.get(`/interviews/${id}`);
      const selected = response.data.data.session;
      if (selected.mode === "live") {
        setLiveSession(selected);
        setMode("live");
        return;
      }
      setLiveSession(null);
      setMode("practice");
      setSession(selected);
      setJobRole(selected.jobRole);
      setExperienceLevel(selected.experienceLevel);
      setInterviewType(selected.interviewType);
      setActiveQuestion(0);
      setDraftAnswers(Object.fromEntries(selected.questions.map((question) => [question._id, question.answer || ""])));
    } catch (requestError) {
      const message = requestMessage(requestError, "Could not load that interview session.");
      setError(message);
      setHistoryError(message);
    }
  }

  async function deleteSession(id) {
    setHistoryError("");
    try {
      await api.delete(`/interviews/${id}`);
      setHistory((items) => items.filter((item) => item._id !== id));
      setSession((current) => current?._id === id ? null : current);
      setLiveSession((current) => current?._id === id ? null : current);
    } catch (requestError) {
      setHistoryError(requestMessage(requestError, "Could not delete that interview session."));
    }
  }

  async function evaluateAnswer() {
    const question = session?.questions?.[activeQuestion];
    const answer = (draftAnswers[question?._id] || "").trim();
    if (!question || answer.length < 20) {
      setError("Write an answer of at least 20 characters before requesting feedback.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const response = await api.post(`/interviews/${session._id}/answer`, {
        questionId: question._id,
        answer,
      }, { timeout: AI_REQUEST_TIMEOUT_MS });
      const evaluatedQuestion = response.data.data.question;
      setSession((current) => ({
        ...current,
        status: "In Progress",
        questions: current.questions.map((item) => item._id === evaluatedQuestion._id ? evaluatedQuestion : item),
      }));
      setDraftAnswers((current) => ({ ...current, [evaluatedQuestion._id]: evaluatedQuestion.answer }));
      await loadHistory();
    } catch (requestError) {
      setError(requestMessage(requestError, "Could not evaluate this answer."));
    } finally {
      setLoading(false);
    }
  }

  async function completeSession() {
    setError("");
    setLoading(true);
    try {
      const response = await api.post(
        `/interviews/${session._id}/complete`,
        null,
        { timeout: AI_REQUEST_TIMEOUT_MS },
      );
      setSession(response.data.data.session);
      await loadHistory();
    } catch (requestError) {
      setError(requestMessage(requestError, "Could not complete this interview session."));
    } finally {
      setLoading(false);
    }
  }

  const question = session?.questions?.[activeQuestion];
  const evaluatedCount = session?.questions?.filter((item) => item.evaluation).length || 0;

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="PRACTICE & PREPARE"
        title="Interview coach"
        description="Practice with typed answers or enter a guided live interview."
      />
      <div className="interview-mode-selector" aria-label="Choose an interview mode">
        <button
          type="button"
          className={`interview-mode-card ${mode === "practice" ? "selected" : ""}`}
          aria-pressed={mode === "practice"}
          onClick={() => setMode("practice")}
        >
          <span className="interview-mode-icon practice"><MessageSquareText size={19} /></span>
          <span className="interview-mode-copy">
            <span className="interview-mode-tag">READY NOW</span>
            <strong>Practice Mode</strong>
            <small>Generate questions, write answers, and review saved AI feedback.</small>
          </span>
          <ChevronRight className="interview-mode-chevron" size={17} />
        </button>
        <button
          type="button"
          className={`interview-mode-card ${mode === "live" ? "selected" : ""}`}
          aria-pressed={mode === "live"}
          onClick={() => setMode("live")}
        >
          <span className="interview-mode-icon live"><Video size={19} /></span>
          <span className="interview-mode-copy">
            <span className="interview-mode-tag preview">AI-POWERED LIVE</span>
            <strong>Live Interview Mode</strong>
            <small>Speak or type answers, receive adaptive questions, and review your performance report.</small>
          </span>
          <ChevronRight className="interview-mode-chevron" size={17} />
        </button>
      </div>
      {mode === "live" ? (
        <LiveInterview
          history={history.filter((item) => item.mode === "live")}
          historyLoading={historyLoading}
          historyError={historyError}
          initialSession={liveSession}
          onOpenSession={openSession}
          onDeleteSession={deleteSession}
          onRefreshHistory={loadHistory}
          onSessionClosed={() => setLiveSession(null)}
        />
      ) : <div className="interview-layout">
        <div className="interview-main">
          <Panel title="Set up a practice session" description="Choose a role, experience level, and interview style.">
            <form className="interview-setup" onSubmit={generateSession}>
              <label className="field"><span>Job role</span><input required minLength={2} maxLength={150} value={jobRole} onChange={(event) => setJobRole(event.target.value)} placeholder="e.g. Product Designer" /></label>
              <label className="field"><span>Experience level</span><select value={experienceLevel} onChange={(event) => setExperienceLevel(event.target.value)}><option>Fresher</option><option>Junior</option><option>Mid-level</option><option>Senior</option><option>Lead</option></select></label>
              <label className="field"><span>Interview type</span><select value={interviewType} onChange={(event) => setInterviewType(event.target.value)}><option>Technical</option><option>Behavioral</option><option>Mixed</option></select></label>
              <label className="field"><span>Number of questions</span><input type="number" min="1" max="15" value={questionCount} onChange={(event) => setQuestionCount(event.target.value)} /></label>
              {error && <p className="form-error field-full" role="alert">{error}</p>}
              <Button type="submit" disabled={loading}><Sparkles size={16} />{loading ? "Generating…" : "Generate interview questions"}</Button>
            </form>
          </Panel>

          {session && question ? (
            <Panel title={`Question ${activeQuestion + 1} of ${session.questions.length}`} description={`${question.category} · ${session.jobRole} · ${session.experienceLevel}`}>
              <div className="question-card"><span className="question-number">{String(activeQuestion + 1).padStart(2, "0")}</span><h2>{question.question}</h2></div>
              <label className="field"><span>Your answer</span><textarea rows="7" minLength={20} maxLength={10000} disabled={Boolean(question.evaluation) || session.status === "Completed"} value={draftAnswers[question._id] ?? question.answer ?? ""} onChange={(event) => setDraftAnswers((current) => ({ ...current, [question._id]: event.target.value }))} placeholder="Write your answer, including a specific example where possible…" /></label>
              {error && <p className="form-error" role="alert">{error}</p>}
              <div className="question-actions">
                <Button variant="secondary" onClick={() => setActiveQuestion((current) => Math.max(0, current - 1))} disabled={activeQuestion === 0 || loading}><ArrowLeft size={15} />Previous</Button>
                {!question.evaluation && session.status !== "Completed" && <Button variant="secondary" onClick={evaluateAnswer} disabled={loading}><MessageSquareText size={15} />{loading ? "Evaluating…" : "Evaluate answer"}</Button>}
                {activeQuestion < session.questions.length - 1
                  ? <Button onClick={() => setActiveQuestion((current) => current + 1)} disabled={loading}>Next question <ArrowRight size={15} /></Button>
                  : session.status === "Completed"
                    ? <span className="connection-pill connected">Completed</span>
                    : <Button onClick={completeSession} disabled={loading || evaluatedCount === 0}><Check size={15} />{loading ? "Completing…" : "Complete session"}</Button>}
              </div>
              {question.evaluation && (
                <div className="feedback-box">
                  <span><MessageSquareText size={16} />AI answer evaluation</span>
                  <div className="evaluation-scores">
                    {["relevance", "correctness", "clarity", "completeness"].map((dimension) => <span key={dimension}><strong>{question.evaluation[dimension]}/10</strong><small>{dimension}</small></span>)}
                  </div>
                  <FeedbackList title="Strengths" items={question.evaluation.strengths} />
                  <FeedbackList title="Improvements" items={question.evaluation.improvements} />
                  <FeedbackList title="Consider including" items={question.evaluation.suggestedAnswerPoints} />
                </div>
              )}
              {session.performanceSummary && <div className="analysis-summary"><span className="analysis-summary-icon"><Check size={18} /></span><div><strong>Performance summary</strong><p>{session.performanceSummary}</p></div></div>}
            </Panel>
          ) : (
            <div className="coach-empty"><span className="coach-empty-icon"><MessageSquareText size={22} /></span><h2>Make room to think out loud</h2><p>Generate a session to practice with questions tailored to your role and experience.</p></div>
          )}
        </div>

        <aside className="interview-aside">
          <Panel title="Interview history" description="Your saved practice sessions">
            {historyError && <p className="form-error" role="alert">{historyError}</p>}
            {historyLoading ? <div className="loading-state"><span className="loading-indicator" />Loading interview history…</div> : history.some((item) => item.mode !== "live") ? (
              <div className="history-list">{history.filter((item) => item.mode !== "live").map((item) => (
                <article className="history-item" key={item._id}>
                  <button type="button" className="history-item-open" onClick={() => openSession(item._id)}><span className="history-icon"><MessageSquareText size={16} /></span><span><strong>{item.jobRole}</strong><small>{item.interviewType} · {dateLabel(item.createdAt)} · {item.status}</small></span><ChevronRight size={15} /></button>
                  <button type="button" className="row-action-button" onClick={() => deleteSession(item._id)} aria-label={`Delete ${item.jobRole} session`}><Trash2 size={15} /></button>
                </article>
              ))}</div>
            ) : <EmptyState title="No sessions yet" description="Generated interview sessions will appear here." />}
          </Panel>
          {session?.status === "Completed" && <Panel title="Session complete" description={`${evaluatedCount} answer(s) evaluated`}><p className="quiet-empty">{session.performanceSummary}</p></Panel>}
        </aside>
      </div>}
    </div>
  );
}
