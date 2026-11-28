import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BriefcaseBusiness, MessageSquareText, Target, TrendingUp } from "lucide-react";
import { Link } from "react-router-dom";
import { Button, EmptyState, PageHeading, Panel } from "../components/common";
import api from "../services/api";

function formatDate(date) {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(date));
}

export default function CareerProgress() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api.get("/dashboard")
      .then((response) => {
        if (active) setDashboard(response.data.data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || "Could not load career progress.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  if (loading) return <div className="loading-state loading-state-page"><span className="loading-indicator" />Loading career progress…</div>;
  if (error) return <div className="error-state" role="alert"><strong>Could not load progress</strong><p>{error}</p></div>;

  const metrics = dashboard?.metrics || {};
  const charts = dashboard?.charts || {};
  const sections = dashboard?.sections || {};
  const overview = [
    { title: "Job applications", value: metrics.totalApplications ?? 0, icon: BriefcaseBusiness, detail: `${metrics.applicationsInProgress ?? 0} currently in progress` },
    { title: "Upcoming interviews", value: metrics.interviewsScheduled ?? 0, icon: MessageSquareText, detail: "Scheduled from your tracked applications" },
    { title: "Latest skill match", value: sections.skillGapSummary ? `${sections.skillGapSummary.matchPercentage}%` : "—", icon: Target, detail: sections.skillGapSummary ? `${sections.skillGapSummary.missingSkillCount} skills to develop` : "Run a skill-gap analysis to begin" },
  ];

  return (
    <div className="page-stack">
      <PageHeading eyebrow="YOUR MOMENTUM" title="Career progress" description="Review activity and outcomes recorded in your CareerPilot account." action={<Link to="/skill-gap"><Button variant="secondary">Review skill gaps <TrendingUp size={15} /></Button></Link>} />
      <section className="progress-overview-grid">
        {overview.map(({ title, value, icon: Icon, detail }) => <article className="progress-overview-card" key={title}><span className="progress-overview-icon"><Icon size={18} /></span><small>{title}</small><strong>{value}</strong><span>{detail}</span></article>)}
      </section>
      <div className="dashboard-grid">
        <Panel title="Monthly application activity" description="Applications submitted over the last 12 months">
          {charts.monthlyApplications?.some((item) => item.count > 0) ? (
            <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><BarChart data={charts.monthlyApplications}><CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" /><XAxis dataKey="month" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="count" name="Applications" fill="#4169E1" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
          ) : <EmptyState title="No application activity" description="Your submitted applications will appear here." />}
        </Panel>
        <Panel title="Interview performance" description={metrics.overallInterviewPerformance != null ? `Overall average: ${metrics.overallInterviewPerformance}/10` : "No completed interview evaluations yet"}>
          {charts.interviewPerformanceTrend?.length ? (
            <div className="progress-performance-list">{charts.interviewPerformanceTrend.map((item, index) => <div className="milestone-item" key={`${item.date}-${index}`}><span className="progress-overview-icon"><MessageSquareText size={17} /></span><div><strong>{item.score}/10</strong><small>{item.date}</small></div></div>)}</div>
          ) : <EmptyState title="No interview scores yet" description="Evaluate answers in Interview Coach to build your performance history." />}
        </Panel>
      </div>
      <Panel title="Recent skill-gap analyses" description="Learning opportunities from your saved comparisons" action={<Link to="/skill-gap" className="panel-link">Analyze skills <TrendingUp size={15} /></Link>}>
        {sections.recentSkillGapAnalyses?.length ? (
          <div className="history-list">{sections.recentSkillGapAnalyses.map((analysis) => <article className="history-item" key={analysis._id}><span className="history-icon"><Target size={16} /></span><div><strong>{analysis.jobTitle || "Role analysis"}</strong><small>{analysis.matchPercentage}% match · {analysis.missingSkills.length} skills to develop · {formatDate(analysis.createdAt)}</small></div></article>)}</div>
        ) : <EmptyState title="No skill-gap analyses" description="Run an analysis to see your real skill comparisons here." />}
      </Panel>
    </div>
  );
}
