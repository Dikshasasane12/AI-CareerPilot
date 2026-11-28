import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Check,
  ChevronRight,
  Clock3,
  LoaderCircle,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Trash2,
  UserRound,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button, EmptyState, Panel } from "../components/common";
import api, { AI_REQUEST_TIMEOUT_MS } from "../services/api";

const durationOptions = [15, 30, 45, 60];
const speechLanguage = "en-US";

function requestMessage(error, fallback) {
  if (error.response?.data?.message) return error.response.data.message;
  if (error.code === "ECONNABORTED") return "The request timed out. Please try again.";
  if (error.message === "Network Error") return "Could not reach the backend. Check that the server is running.";
  return fallback;
}

function localRecognitionApi() {
  if (typeof window === "undefined") return null;
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (
    !Recognition ||
    !Recognition.prototype ||
    !("processLocally" in Recognition.prototype) ||
    typeof Recognition.available !== "function" ||
    typeof Recognition.install !== "function"
  ) {
    return null;
  }
  return Recognition;
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

function cameraErrorMessage(error) {
  if (error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError") {
    return "Camera access was denied. You can continue without video or enable it in browser settings.";
  }
  if (error?.name === "NotFoundError" || error?.name === "DevicesNotFoundError") {
    return "No camera was found. You can continue using the typed-answer option.";
  }
  if (error?.name === "NotReadableError" || error?.name === "TrackStartError") {
    return "The camera is unavailable or being used by another app.";
  }
  return "Could not start the camera. You can continue without video.";
}

export default function LiveInterview({
  history = [],
  historyLoading = false,
  historyError = "",
  initialSession = null,
  onOpenSession = () => {},
  onDeleteSession = () => {},
  onRefreshHistory = () => {},
  onSessionClosed = () => {},
}) {
  const [jobRole, setJobRole] = useState("");
  const [category, setCategory] = useState("Technical");
  const [difficulty, setDifficulty] = useState("Intermediate");
  const [duration, setDuration] = useState(30);
  const [session, setSession] = useState(null);
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [cameraStream, setCameraStream] = useState(null);
  const [cameraStatus, setCameraStatus] = useState("Camera has not been requested.");
  const [speechStatus, setSpeechStatus] = useState("On-device speech is not enabled.");
  const [speechReady, setSpeechReady] = useState(false);
  const [microphoneOn, setMicrophoneOn] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [interviewerSpeaking, setInterviewerSpeaking] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const videoRef = useRef(null);
  const cameraStreamRef = useRef(null);
  const cameraRequestIdRef = useRef(0);
  const mountedRef = useRef(true);
  const recognitionRef = useRef(null);
  const recognizedTextRef = useRef("");
  const lastSpokenQuestionRef = useRef(null);
  const Recognition = useMemo(() => localRecognitionApi(), []);

  const question = session?.questions?.[session.questions.length - 1] || null;
  const isActive = session?.status === "In Progress";
  const isPaused = session?.status === "Paused";
  const isCompleted = session?.status === "Completed";
  const activeSessionRef = useRef(isActive);
  activeSessionRef.current = isActive;
  const totalQuestions = session
    ? Math.min(15, Math.ceil(session.durationMinutes / 3))
    : 0;
  const completedQuestions =
    session?.questions?.filter((item) => ["Answered", "Skipped"].includes(item.status)).length || 0;
  const durationSeconds = (session?.durationMinutes || 0) * 60;
  const remainingSeconds = Math.max(0, durationSeconds - elapsedSeconds);
  const progressPercent = totalQuestions
    ? Math.min(100, Math.round((completedQuestions / totalQuestions) * 100))
    : 0;

  useEffect(() => {
    if (!initialSession) return;
    setSession(initialSession);
    setJobRole(initialSession.jobRole || "");
    setCategory(initialSession.interviewType || "Technical");
    setDifficulty(initialSession.difficulty || "Intermediate");
    setDuration(initialSession.durationMinutes || 30);
    const startedAt = new Date(initialSession.startedAt || initialSession.createdAt).getTime();
    const pausedSeconds =
      (Number(initialSession.pausedDurationSeconds) || 0) +
      (initialSession.status === "Paused" && initialSession.pausedAt
        ? Math.max(0, Math.floor((Date.now() - new Date(initialSession.pausedAt).getTime()) / 1000))
        : 0);
    const elapsed = initialSession.elapsedSeconds ??
      (Number.isFinite(startedAt)
        ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000) - pausedSeconds)
        : 0);
    setElapsedSeconds(elapsed);
  }, [initialSession]);

  const stopCamera = useCallback(() => {
    cameraRequestIdRef.current += 1;
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    setCameraStream(null);
    setCameraStatus("Camera is off.");
  }, []);

  const stopLocalSpeech = useCallback(() => {
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try {
        recognition.stop();
      } catch (stopError) {
        if (stopError?.name !== "InvalidStateError") {
          setSpeechStatus("The microphone could not be stopped cleanly; leave the room to release it.");
        }
      }
    }
    setMicrophoneOn(false);
    setInterimTranscript("");
  }, []);

  useEffect(() => {
    if (!videoRef.current || !cameraStream) return undefined;
    videoRef.current.srcObject = cameraStream;
    const playResult = videoRef.current.play();
    if (playResult?.catch) {
      playResult.catch(() => setCameraStatus("Camera is connected, but the preview could not start."));
    }
    return () => {
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [cameraStream]);

  useEffect(() => {
    if (!isActive) return undefined;
    const intervalId = window.setInterval(() => {
      setElapsedSeconds((current) => current + 1);
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [isActive]);

  useEffect(() => {
    setTranscript("");
    setInterimTranscript("");
    recognizedTextRef.current = "";
  }, [question?._id]);

  useEffect(() => {
    if (!question || !isActive || !voiceEnabled) {
      window.speechSynthesis?.cancel();
      setInterviewerSpeaking(false);
      return undefined;
    }
    if (lastSpokenQuestionRef.current === question._id) return undefined;
    if (!("speechSynthesis" in window) || typeof window.SpeechSynthesisUtterance !== "function") {
      setVoiceEnabled(false);
      return undefined;
    }

    lastSpokenQuestionRef.current = question._id;
    const utterance = new window.SpeechSynthesisUtterance(question.question);
    utterance.onstart = () => setInterviewerSpeaking(true);
    utterance.onend = () => setInterviewerSpeaking(false);
    utterance.onerror = () => {
      setInterviewerSpeaking(false);
      setVoiceEnabled(false);
    };
    window.speechSynthesis.cancel();
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      setInterviewerSpeaking(false);
      setVoiceEnabled(false);
    }
    return () => {
      utterance.onstart = null;
      utterance.onend = null;
      utterance.onerror = null;
      window.speechSynthesis?.cancel();
    };
  }, [question?._id, question?.question, isActive, voiceEnabled]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cameraRequestIdRef.current += 1;
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (recognition) {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        try {
          recognition.stop();
        } catch (stopError) {
          if (stopError?.name !== "InvalidStateError") {
            console.error("Could not stop on-device speech recognition during cleanup.");
          }
        }
      }
      window.speechSynthesis?.cancel();
    };
  }, []);

  async function requestCamera() {
    if (!mountedRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatus("This browser does not support camera preview.");
      return;
    }
    const requestId = ++cameraRequestIdRef.current;
    setCameraStatus("Requesting camera permission…");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (!mountedRef.current || requestId !== cameraRequestIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      cameraStreamRef.current = stream;
      setCameraStream(stream);
      setCameraStatus("Camera preview is on. Video stays on this device.");
    } catch (cameraError) {
      if (!mountedRef.current || requestId !== cameraRequestIdRef.current) return;
      setCameraStatus(cameraErrorMessage(cameraError));
    }
  }

  async function startInterview(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await api.post(
        "/interviews/live",
        {
          jobRole: jobRole.trim(),
          interviewType: category,
          difficulty,
          durationMinutes: Number(duration),
        },
        { timeout: AI_REQUEST_TIMEOUT_MS },
      );
      if (!mountedRef.current) return;
      setSession(response.data.data.session);
      setElapsedSeconds(0);
      setSpeechStatus(
        Recognition
          ? "On-device speech can be enabled if a local language pack is available."
          : "On-device speech is not supported in this browser. Use the typed-answer option.",
      );
      onRefreshHistory();
      await requestCamera();
    } catch (requestError) {
      setError(requestMessage(requestError, "Could not start the live interview."));
    } finally {
      setLoading(false);
    }
  }

  async function enableLocalSpeech() {
    if (!Recognition || !isActive) return;
    setError("");
    setSpeechStatus("Checking on-device speech language availability…");
    try {
      const availability = await Recognition.available({
        langs: [speechLanguage],
        processLocally: true,
      });
      if (!mountedRef.current || !activeSessionRef.current) return;
      if (availability === "unavailable") {
        setSpeechStatus("This browser has no local speech pack for this language. Type your answer instead.");
        setSpeechReady(false);
        return;
      }
      if (availability === "downloadable") {
        setSpeechStatus("Installing the on-device speech language pack…");
        const installed = await Recognition.install({ langs: [speechLanguage] });
        if (!mountedRef.current || !activeSessionRef.current) return;
        if (!installed) {
          setSpeechStatus("The local language pack could not be installed. Type your answer instead.");
          setSpeechReady(false);
          return;
        }
      } else if (availability === "downloading") {
        setSpeechStatus("The local language pack is still downloading. Try enabling speech again shortly.");
        setSpeechReady(false);
        return;
      }
      setSpeechReady(true);
      setSpeechStatus("On-device speech is ready. Only the editable text transcript can be submitted.");
      startLocalRecognition();
    } catch {
      if (!mountedRef.current) return;
      setSpeechReady(false);
      setSpeechStatus("Local speech could not be started. Use the typed-answer option; cloud recognition is not used.");
    }
  }

  function startLocalRecognition() {
    if (!Recognition || !activeSessionRef.current || !mountedRef.current) return;
    stopLocalSpeech();
    try {
      const recognition = new Recognition();
      recognition.processLocally = true;
      recognition.lang = speechLanguage;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = (event) => {
        let interim = "";
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          const text = result[0]?.transcript?.trim();
          if (!text) continue;
          if (result.isFinal) {
            recognizedTextRef.current = [recognizedTextRef.current, text].filter(Boolean).join(" ");
          } else {
            interim = [interim, text].filter(Boolean).join(" ");
          }
        }
        setTranscript(recognizedTextRef.current);
        setInterimTranscript(interim);
      };
      recognition.onerror = (event) => {
        setMicrophoneOn(false);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setSpeechStatus("Microphone permission was denied. You can type your answer instead.");
        } else {
          setSpeechStatus("Local speech recognition stopped. You can retry or type your answer.");
        }
        recognitionRef.current = null;
      };
      recognition.onend = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
          setMicrophoneOn(false);
          setSpeechStatus("Speech recognition stopped. Review your transcript or restart it.");
        }
      };
      recognitionRef.current = recognition;
      recognition.start();
      setMicrophoneOn(true);
      setSpeechStatus("Listening on this device. Review and edit the transcript before submitting.");
    } catch {
      recognitionRef.current = null;
      setMicrophoneOn(false);
      setSpeechStatus("Local speech recognition could not start. Use the typed-answer option.");
    }
  }

  function toggleMicrophone() {
    if (microphoneOn) {
      stopLocalSpeech();
      setSpeechStatus("Microphone is off. Your transcript is retained for editing.");
      return;
    }
    startLocalRecognition();
  }

  async function submitAnswer() {
    if (!session || !question || !isActive) return;
    if (transcript.trim().length < 20) {
      setError("Enter or dictate at least 20 characters before submitting your transcript.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      stopLocalSpeech();
      const response = await api.post(
        `/interviews/${session._id}/live/answer`,
        { questionId: question._id, answer: transcript.trim() },
        { timeout: AI_REQUEST_TIMEOUT_MS },
      );
      setSession(response.data.data.session);
    } catch (requestError) {
      setError(requestMessage(requestError, "Could not evaluate this answer."));
    } finally {
      setLoading(false);
    }
  }

  async function skipQuestion() {
    if (!session || !question || !isActive) return;
    setError("");
    setLoading(true);
    try {
      stopLocalSpeech();
      const response = await api.post(`/interviews/${session._id}/live/skip`, {
        questionId: question._id,
      });
      setSession(response.data.data.session);
    } catch (requestError) {
      setError(requestMessage(requestError, "Could not skip this question."));
    } finally {
      setLoading(false);
    }
  }

  async function continueInterview() {
    if (!session || !question || !isActive) return;
    setError("");
    setLoading(true);
    try {
      const response = await api.post(
        `/interviews/${session._id}/live/next`,
        { questionId: question._id },
        { timeout: AI_REQUEST_TIMEOUT_MS },
      );
      setSession(response.data.data.session);
      if (response.data.data.hasMoreQuestions === false) {
        setSpeechStatus("You have reached the question limit. Complete the interview to view your report.");
      }
    } catch (requestError) {
      setError(requestMessage(requestError, "Could not prepare the next question."));
    } finally {
      setLoading(false);
    }
  }

  async function pauseInterview() {
    if (!session || !isActive) return;
    setError("");
    activeSessionRef.current = false;
    stopCamera();
    stopLocalSpeech();
    window.speechSynthesis?.cancel();
    setInterviewerSpeaking(false);
    setLoading(true);
    try {
      const response = await api.post(`/interviews/${session._id}/live/pause`);
      setSession(response.data.data.session);
      onRefreshHistory();
    } catch (requestError) {
      activeSessionRef.current = true;
      setError(requestMessage(requestError, "Could not pause the interview."));
    } finally {
      setLoading(false);
    }
  }

  async function resumeInterview() {
    if (!session || !isPaused) return;
    setError("");
    setLoading(true);
    try {
      const response = await api.post(`/interviews/${session._id}/live/resume`);
      if (!mountedRef.current) return;
      setSession(response.data.data.session);
      onRefreshHistory();
      await requestCamera();
    } catch (requestError) {
      setError(requestMessage(requestError, "Could not resume the interview."));
    } finally {
      setLoading(false);
    }
  }

  async function endInterview() {
    if (!session || (!isActive && !isPaused)) return;
    setError("");
    activeSessionRef.current = false;
    setLoading(true);
    stopCamera();
    stopLocalSpeech();
    window.speechSynthesis?.cancel();
    try {
      const response = await api.post(
        `/interviews/${session._id}/live/complete`,
        null,
        { timeout: AI_REQUEST_TIMEOUT_MS },
      );
      setSession(response.data.data.session);
      onRefreshHistory();
    } catch (requestError) {
      activeSessionRef.current = session.status === "In Progress";
      setError(requestMessage(requestError, "Could not complete the interview and save its report."));
    } finally {
      setLoading(false);
    }
  }

  function repeatQuestion() {
    if (!question || !isActive || !voiceEnabled) return;
    if (!("speechSynthesis" in window) || typeof window.SpeechSynthesisUtterance !== "function") {
      setVoiceEnabled(false);
      setSpeechStatus("Spoken questions are not supported here. Read the question on screen.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(question.question);
    utterance.onstart = () => setInterviewerSpeaking(true);
    utterance.onend = () => setInterviewerSpeaking(false);
    utterance.onerror = () => {
      setInterviewerSpeaking(false);
      setVoiceEnabled(false);
      setSpeechStatus("Question playback failed. You can continue with the text-only question.");
    };
    lastSpokenQuestionRef.current = question._id;
    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      setInterviewerSpeaking(false);
      setVoiceEnabled(false);
      setSpeechStatus("Question playback failed. You can continue with the text-only question.");
    }
  }

  function changeTranscript(value) {
    setTranscript(value);
    recognizedTextRef.current = value;
  }

  function resetRoom() {
    stopCamera();
    stopLocalSpeech();
    window.speechSynthesis?.cancel();
    setSession(null);
    onSessionClosed();
    setError("");
    setElapsedSeconds(0);
    setSpeechReady(false);
    setSpeechStatus("On-device speech is not enabled.");
    setCameraStatus("Camera has not been requested.");
  }

  if (!session) {
    return (
      <div className="live-interview">
        <Panel
          title="Set up your live interview"
          description="Choose a role and interview format. Camera access is requested only after you start."
        >
          <form className="interview-setup live-interview-setup" onSubmit={startInterview}>
            <label className="field field-full">
              <span>Job role</span>
              <input
                required
                minLength={2}
                maxLength={150}
                value={jobRole}
                onChange={(event) => setJobRole(event.target.value)}
                placeholder="e.g. Product Designer"
              />
            </label>

            <label className="field">
              <span>Interview category</span>
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option>Technical</option>
                <option value="Behavioral">HR</option>
                <option>Mixed</option>
              </select>
            </label>

            <label className="field">
              <span>Difficulty</span>
              <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </label>

            <label className="field">
              <span>Interview duration</span>
              <select value={duration} onChange={(event) => setDuration(Number(event.target.value))}>
                {durationOptions.map((minutes) => (
                  <option key={minutes} value={minutes}>{minutes} minutes</option>
                ))}
              </select>
            </label>

            <div className="live-preview-notice field-full" role="note">
              <ShieldCheck size={17} />
              <p>
                Video is preview-only and never recorded or uploaded. Speech recognition is enabled only when
                genuine on-device support is available; otherwise, use the editable typed-answer field.
              </p>
            </div>
            {error && <p className="form-error field-full" role="alert">{error}</p>}
            <Button type="submit" disabled={loading}>
              {loading ? <LoaderCircle className="live-spin" size={16} /> : <Video size={16} />}
              {loading ? "Starting interview…" : "Start Interview"}
            </Button>
          </form>
        </Panel>
        <Panel title="Live interview history" description="Resume an active session or review a completed report.">
          {historyError && <p className="form-error" role="alert">{historyError}</p>}
          {historyLoading ? (
            <div className="loading-state"><span className="loading-indicator" />Loading live interviews…</div>
          ) : history.length ? (
            <div className="history-list">
              {history.map((item) => (
                <article className="history-item" key={item._id}>
                  <button type="button" className="history-item-open" onClick={() => onOpenSession(item._id)}>
                    <span className="history-icon"><Video size={16} /></span>
                    <span>
                      <strong>{item.jobRole}</strong>
                      <small>{item.interviewType === "Behavioral" ? "HR" : item.interviewType} · {item.difficulty} · {new Date(item.createdAt).toLocaleDateString()} · {item.status}</small>
                    </span>
                    <ChevronRight size={15} />
                  </button>
                  <button
                    type="button"
                    className="row-action-button"
                    onClick={() => onDeleteSession(item._id)}
                    aria-label={`Delete ${item.jobRole} live interview`}
                  ><Trash2 size={15} /></button>
                </article>
              ))}
            </div>
          ) : <EmptyState title="No live interviews yet" description="Completed live sessions and reports will appear here." />}
        </Panel>
      </div>
    );
  }

  if (isCompleted) {
    const report = session.performanceReport;
    return (
      <section className="live-interview" aria-label="Live interview report">
        <div className="live-room-toolbar">
          <span className="live-status-pill complete"><Check size={14} />Interview complete</span>
          <Button variant="secondary" onClick={resetRoom}>New interview</Button>
        </div>
        <Panel
          title="Your interview report"
          description="Scores reflect answer relevance, correctness, clarity, and structure—not appearance or personality."
          className="live-report-panel"
        >
          {report ? (
            <>
              <div className="live-report-score">
                <strong>{report.overallScore == null ? "—" : report.overallScore}<small>{report.overallScore == null ? "" : "/10"}</small></strong>
                <span>Overall performance</span>
              </div>
              <div className="live-report-metrics">
                {[
                  ["technicalKnowledgeScore", "Technical knowledge"],
                  ["answerRelevanceScore", "Answer relevance"],
                  ["communicationClarityScore", "Communication clarity"],
                  ["answerStructureScore", "Answer structure"],
                ].map(([field, label]) => (
                  <div key={field}><strong>{report[field] == null ? "Not scored" : `${report[field]}/10`}</strong><span>{label}</span></div>
                ))}
              </div>
              <div className="live-report-summary"><h3>Summary</h3><p>{report.summary}</p></div>
              <div className="live-report-columns">
                {[
                  ["Strengths", report.strengths],
                  ["Areas for improvement", report.areasForImprovement],
                  ["Recommended topics", report.recommendedTopics],
                ].map(([title, items]) => (
                  <div key={title} className="live-report-list">
                    <h3>{title}</h3>
                    {items?.length ? <ul>{items.map((item, index) => <li key={`${title}-${index}`}>{item}</li>)}</ul> : <p>No items available.</p>}
                  </div>
                ))}
              </div>
              <div className="live-report-questions">
                <h3>Question-by-question feedback</h3>
                {session.questions.map((item, index) => (
                  <article key={item._id}>
                    <strong>Question {index + 1}: {item.question}</strong>
                    {item.status === "Skipped" ? <p>This question was skipped.</p> : !item.evaluation ? <p>No answer was evaluated for this question.</p> : (
                      <>
                        <p>{item.evaluation?.improvements?.join(" ") || "No improvement notes were returned."}</p>
                        {item.evaluation?.suggestedAnswer && (
                          <details><summary>Suggested answer outline</summary><p>{item.evaluation.suggestedAnswer}</p></details>
                        )}
                      </>
                    )}
                  </article>
                ))}
              </div>
            </>
          ) : <p className="form-error" role="alert">The saved report is unavailable. Reopen this session from interview history.</p>}
        </Panel>
      </section>
    );
  }

  return (
    <section className="live-interview" aria-label="Live interview room">
      <div className="live-room-toolbar">
        <div>
          <span className={`live-status-pill ${isPaused ? "paused" : "active"}`}>
            <span className="live-status-dot" />
            {isPaused ? "Paused" : "Live interview"}
          </span>
          <span className="live-role-label">{session.jobRole} · {session.difficulty}</span>
        </div>
        <div className="live-room-timer" aria-label={`Time remaining ${formatTime(remainingSeconds)}`}>
          <Clock3 size={15} />
          <span>{formatTime(remainingSeconds)}</span>
          <small>remaining</small>
        </div>
      </div>

      <div className="live-room-grid">
        <div className="live-room-main">
          <Panel className={`live-interviewer-panel ${interviewerSpeaking ? "speaking" : ""}`}>
            <div className={`live-interviewer-avatar ${interviewerSpeaking ? "speaking" : ""}`}>
              <UserRound size={32} />
            </div>
            <span className="live-preview-label"><Sparkles size={13} /> AI interviewer</span>
            <h2>{interviewerSpeaking ? "Speaking…" : isPaused ? "Interview paused" : "Listening to your response"}</h2>
            <p>{session.jobRole} · {session.interviewType} · {session.difficulty}</p>
          </Panel>

          <Panel
            title={`Question ${session.questions.length} of ${totalQuestions}`}
            description={question ? `${question.category} · ${session.jobRole}` : "Preparing the next question"}
            className="live-question-panel"
          >
            {question && <>
              <span className="live-preview-label">QUESTION {String(session.questions.length).padStart(2, "0")}</span>
              <h2>{question.question}</h2>
              <div className="live-question-actions">
                <Button variant="secondary" onClick={repeatQuestion} disabled={!isActive || !voiceEnabled}>
                  <RotateCcw size={15} />Repeat question
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    if (voiceEnabled) {
                      window.speechSynthesis?.cancel();
                      setInterviewerSpeaking(false);
                      setVoiceEnabled(false);
                    } else {
                      setVoiceEnabled(true);
                      lastSpokenQuestionRef.current = null;
                    }
                  }}
                  aria-pressed={!voiceEnabled}
                >
                  {voiceEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                  {voiceEnabled ? "Voice on" : "Text only"}
                </Button>
              </div>
            </>}
          </Panel>

          {question?.evaluation && (
            <Panel title="Answer feedback" className="live-answer-feedback">
              <div className="evaluation-scores">
                {[
                  ["relevance", question.evaluation.relevance],
                  ["correctness", question.evaluation.correctness],
                  ["clarity", question.evaluation.clarity],
                  ["structure", question.evaluation.answerStructure],
                ].map(([label, value]) => <span key={label}><strong>{value}/10</strong><small>{label}</small></span>)}
              </div>
              {question.evaluation.strengths?.length > 0 && <p><strong>Strengths: </strong>{question.evaluation.strengths.join(" ")}</p>}
              {question.evaluation.improvements?.length > 0 && <p><strong>Try next: </strong>{question.evaluation.improvements.join(" ")}</p>}
              {question.evaluation.suggestedAnswer && (
                <details><summary>Suggested answer outline</summary><p>{question.evaluation.suggestedAnswer}</p></details>
              )}
            </Panel>
          )}
        </div>

        <aside className="live-room-aside">
          <Panel title="Your camera" description={cameraStatus}>
            <div className={`live-camera-frame ${cameraStream ? "has-camera" : ""}`}>
              {cameraStream
                ? <video ref={videoRef} autoPlay muted playsInline aria-label="Local camera preview" />
                : <div className="live-camera-placeholder"><Camera size={25} /><strong>Camera preview</strong><span>Preview only · not recorded</span></div>}
            </div>
            <Button
              variant="secondary"
              onClick={cameraStream ? stopCamera : requestCamera}
              disabled={!isActive || loading}
            >
              {cameraStream ? <CameraOff size={15} /> : <Camera size={15} />}
              {cameraStream ? "Turn camera off" : "Turn camera on"}
            </Button>
          </Panel>

          <Panel title="Answer input" description={speechStatus}>
            {Recognition && !speechReady && isActive && (
              <Button variant="secondary" onClick={enableLocalSpeech} disabled={loading}>
                <Mic size={15} />Enable on-device speech
              </Button>
            )}
            {speechReady && (
              <Button variant="secondary" onClick={toggleMicrophone} disabled={!isActive || loading}>
                {microphoneOn ? <MicOff size={15} /> : <Mic size={15} />}
                {microphoneOn ? "Stop microphone" : "Start microphone"}
              </Button>
            )}
            <label className="field live-transcript-field">
              <span>Editable transcript / typed answer</span>
              <textarea
                rows="5"
                maxLength={10000}
                disabled={!isActive || Boolean(question?.evaluation)}
                value={transcript}
                onChange={(event) => changeTranscript(event.target.value)}
                placeholder="Type your answer or review and edit the local speech transcript before submission…"
              />
            </label>
            {interimTranscript && <p className="live-interim-transcript" aria-live="polite">Listening: {interimTranscript}</p>}
            {error && <p className="form-error" role="alert">{error}</p>}
            {question && !question.evaluation && (
              <Button onClick={submitAnswer} disabled={!isActive || loading || transcript.trim().length < 20}>
                {loading ? <LoaderCircle className="live-spin" size={15} /> : <Check size={15} />}
                {loading ? "Evaluating answer…" : "Submit answer"}
              </Button>
            )}
          </Panel>

          <Panel title="Interview progress">
            <div className="live-progress-heading">
              <span>Answered or skipped</span>
              <strong>{completedQuestions} / {totalQuestions}</strong>
            </div>
            <div
              className="live-progress-track"
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Interview question progress"
            ><span style={{ width: `${progressPercent}%` }} /></div>
            <div className="live-session-details">
              <span>{session.interviewType === "Behavioral" ? "HR" : session.interviewType}</span>
              <span>{session.difficulty}</span>
              <span>{session.durationMinutes} minutes</span>
            </div>
          </Panel>
        </aside>
      </div>

      <div className="live-room-controls">
        <div className="live-control-group">
          {isActive && <>
            <Button variant="secondary" onClick={pauseInterview} disabled={loading}><Pause size={15} />Pause interview</Button>
            {question && (question.status === "Answered" || question.status === "Skipped") && session.questions.length < totalQuestions && remainingSeconds > 0 && (
              <Button onClick={continueInterview} disabled={loading}>
                {loading ? <LoaderCircle className="live-spin" size={15} /> : <Sparkles size={15} />}
                {loading ? "Preparing…" : "Next question"}
              </Button>
            )}
            {question?.status === "Pending" && !question.evaluation && (
              <Button variant="secondary" onClick={skipQuestion} disabled={loading}><SkipForward size={15} />Skip question</Button>
            )}
          </>}
          {isPaused && <Button onClick={resumeInterview} disabled={loading}><Play size={15} />Resume interview</Button>}
          {(isActive || isPaused) && (
            <Button variant="secondary" onClick={endInterview} disabled={loading}>
              {loading ? <LoaderCircle className="live-spin" size={15} /> : <Check size={15} />}
              {loading ? "Preparing report…" : "End interview"}
            </Button>
          )}
        </div>
        <p><ShieldCheck size={14} /> Camera preview only. No recording, media upload, or raw audio transmission.</p>
      </div>
    </section>
  );
}
