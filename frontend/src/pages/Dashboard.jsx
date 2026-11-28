import { useEffect, useState } from "react";
import { ArrowRight, BriefcaseBusiness, ChevronRight, Clock3, MessageSquareText, Sparkles, Target } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Link } from "react-router-dom";
import api from "../services/api";
import { Button, EmptyState, Panel, StatusBadge } from "../components/common";
import { useAuth } from "../context/AuthContext";

function formatDate(date) {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(date));
}

export default function Dashboard() {
  const { user } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadDashboard() {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/dashboard");
      setDashboard(response.data.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load dashboard data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return <div className="loading-state loading-state-page"><span className="loading-indicator" />Loading career dashboard…</div>;
  }

  if (error) {
    return <div className="error-state" role="alert"><strong>Could not load dashboard</strong><p>{error}</p><Button variant="secondary" onClick={loadDashboard}>Try again</Button></div>;
  }

  const metrics = dashboard?.metrics || {};
  const charts = dashboard?.charts || {};
  const sections = dashboard?.sections || {};
  const stats = [
    { title: "Total applications", value: metrics.totalApplications || 0, icon: BriefcaseBusiness, color: "blue" },
    { title: "Applications in progress", value: metrics.applicationsInProgress || 0, icon: Target, color: "violet" },
    { title: "Interviews scheduled", value: metrics.interviewsScheduled || 0, icon: MessageSquareText, color: "green" },
    { title: "Offers received", value: metrics.offersReceived || 0, icon: Sparkles, color: "amber" },
    { title: "Rejected applications", value: metrics.rejectedApplications || 0, icon: BriefcaseBusiness, color: "blue" },
    { title: "Interview performance", value: metrics.overallInterviewPerformance ?? "—", icon: MessageSquareText, color: "green" },
  ];

  return (
    <div className="page-stack">
      <section className="welcome-panel">
        <div className="welcome-copy">
          <div className="welcome-overline"><span className="welcome-dot" /> YOUR CAREER WORKSPACE</div>
          <h1>Welcome back{user?.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}.</h1>
          <p>Your career journey, organized in one place.</p>
          <Link to="/applications"><Button>Analyze or manage applications <ArrowRight size={16} /></Button></Link>
        </div>
      </section>

      <section className="stats-grid" aria-label="Career statistics">
        {stats.map(({ title, value, icon: Icon, color }) => (
          <article className="stat-card" key={title}>
            <div className="stat-top"><span className={`stat-icon stat-icon-${color}`}><Icon size={18} /></span></div>
            <p className="stat-value">{value}</p>
            <div className="stat-bottom"><span>{title}</span></div>
          </article>
        ))}
      </section>

      <div className="dashboard-grid">
        <Panel title="Applications by status" description="Current portfolio across application stages">
          {charts.applicationsByStatus?.some((item) => item.count > 0) ? (
            <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={charts.applicationsByStatus}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" /><XAxis dataKey="status" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="count" fill="#4169E1" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
          ) : <EmptyState title="No application data" description="Add applications to see status insights." />}
        </Panel>
        <Panel title="Monthly applications" description="Applications submitted over the last 12 months">
          {charts.monthlyApplications?.some((item) => item.count > 0) ? (
            <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><LineChart data={charts.monthlyApplications}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" /><XAxis dataKey="month" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip /><Line type="monotone" dataKey="count" stroke="#4169E1" strokeWidth={2} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>
          ) : <EmptyState title="No monthly activity" description="Application dates will appear here as you add records." />}
        </Panel>
      </div>

      <div className="dashboard-grid dashboard-grid-bottom">
        <Panel title="Recent applications" description="The latest activity in your job search" action={<Link to="/applications" className="panel-link">View all <ChevronRight size={15} /></Link>}>
          {sections.recentApplications?.length ? <div className="recent-applications">{sections.recentApplications.map((application) => (
            <div className="recent-app-row" key={application._id}>
              <span className="company-monogram">{application.companyName.slice(0, 1).toUpperCase()}</span>
              <div className="recent-app-company"><strong>{application.companyName}</strong><span>{application.jobTitle}</span></div>
              <time>{formatDate(application.applicationDate)}</time><StatusBadge status={application.status} />
            </div>
          ))}</div> : <EmptyState title="No applications yet" description="Your recent applications will appear here." />}
        </Panel>
        <Panel title="Upcoming interviews" description="Applications with future interview dates">
          {sections.upcomingInterviews?.length ? <div className="interview-list">{sections.upcomingInterviews.map((application) => (
            <article className="interview-item" key={application._id}>
              <div className="interview-details"><strong>{application.companyName}</strong><span>{application.jobTitle}</span><small><Clock3 size={13} />{formatDate(application.interviewDate)}</small></div>
              <ChevronRight size={16} />
            </article>
          ))}</div> : <EmptyState title="No upcoming interviews" description="Future interview dates will appear here." />}
        </Panel>
      </div>

      <div className="dashboard-grid">
        <Panel title="Interview performance" description={metrics.overallInterviewPerformance != null ? `Overall average: ${metrics.overallInterviewPerformance}/10` : "No completed interview evaluations yet"}>
          {charts.interviewPerformanceTrend?.length ? (
            <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><LineChart data={charts.interviewPerformanceTrend}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" /><XAxis dataKey="date" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis domain={[0, 10]} tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip /><Line type="monotone" dataKey="score" stroke="#48A88A" strokeWidth={2} /></LineChart></ResponsiveContainer></div>
          ) : <EmptyState title="No performance trend" description="Complete interview answers to build this chart." />}
        </Panel>
        <Panel title="Skill gap overview" description={sections.skillGapSummary ? `Latest match: ${sections.skillGapSummary.matchPercentage}%` : "No skill-gap analyses yet"}>
          {charts.skillGapOverview?.length ? (
            <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={charts.skillGapOverview}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" /><XAxis dataKey="name" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="count" fill="#7653BF" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
          ) : <EmptyState title="No skill-gap summary" description="Run a skill-gap analysis to see real progress." />}
        </Panel>
      </div>
      <div className="dashboard-grid dashboard-grid-bottom">
        <Panel title="Recent interview sessions" description="Your latest saved practice sessions" action={<Link to="/interview-coach" className="panel-link">Open coach <ChevronRight size={15} /></Link>}>
          {sections.recentInterviewSessions?.length ? <div className="history-list">{sections.recentInterviewSessions.map((session) => (
            <article className="history-item" key={session._id}>
              <span className="history-icon"><MessageSquareText size={16} /></span>
              <div><strong>{session.jobRole}</strong><small>{session.interviewType} · {session.status} · {formatDate(session.createdAt)}</small></div>
            </article>
          ))}</div> : <EmptyState title="No interview sessions" description="Generate a session in Interview Coach to see it here." />}
        </Panel>
        <Panel title="Recent skill-gap analyses" description="Your latest resume and role comparisons" action={<Link to="/skill-gap" className="panel-link">Analyze skills <ChevronRight size={15} /></Link>}>
          {sections.recentSkillGapAnalyses?.length ? <div className="history-list">{sections.recentSkillGapAnalyses.map((analysis) => (
            <article className="history-item" key={analysis._id}>
              <span className="history-icon"><Target size={16} /></span>
              <div><strong>{analysis.jobTitle || "Role analysis"}</strong><small>{analysis.matchPercentage}% match · {formatDate(analysis.createdAt)}</small></div>
            </article>
          ))}</div> : <EmptyState title="No skill-gap analyses" description="Run a skill-gap analysis to see your results here." />}
        </Panel>
      </div>
    </div>
  );
}
