const JobApplication = require("../models/JobApplication");
const InterviewSession = require("../models/InterviewSession");
const SkillGapAnalysis = require("../models/SkillGapAnalysis");

function toMonthKey(date) {
  if (!date) return "";
  const value = new Date(date);
  if (Number.isNaN(value.getTime())) return "";
  return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}`;
}

async function getDashboard(req, res, next) {
  try {
    const userId = req.user._id;
    const now = new Date();
    const twelveMonthsAgo = new Date(now);
    twelveMonthsAgo.setUTCMonth(twelveMonthsAgo.getUTCMonth() - 11);
    twelveMonthsAgo.setUTCDate(1);
    twelveMonthsAgo.setUTCHours(0, 0, 0, 0);

    const [
      totalApplications,
      applicationsByStatus,
      inProgressCount,
      scheduledInterviewCount,
      offeredCount,
      rejectedCount,
      recentApplications,
      upcomingApplications,
      monthlyApplications,
      interviewSessions,
      recentSkillAnalyses,
    ] = await Promise.all([
      JobApplication.countDocuments({ user: userId }),
      JobApplication.aggregate([
        { $match: { user: userId } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      JobApplication.countDocuments({ user: userId, status: { $in: ["Applied", "Screening", "Interview"] } }),
      JobApplication.countDocuments({
        user: userId,
        status: "Interview",
        interviewDate: { $gte: now },
      }),
      JobApplication.countDocuments({ user: userId, status: "Offer" }),
      JobApplication.countDocuments({ user: userId, status: "Rejected" }),
      JobApplication.find({ user: userId }).sort({ applicationDate: -1 }).limit(5),
      JobApplication.find({
        user: userId,
        interviewDate: { $gte: now },
      }).sort({ interviewDate: 1 }).limit(5),
      JobApplication.aggregate([
        { $match: { user: userId, applicationDate: { $gte: twelveMonthsAgo } } },
        {
          $group: {
            _id: {
              year: { $year: "$applicationDate" },
              month: { $month: "$applicationDate" },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
      ]),
      InterviewSession.find({ user: userId }).sort({ createdAt: -1 }).limit(100),
      SkillGapAnalysis.find({ user: userId }).sort({ createdAt: -1 }).limit(5),
    ]);

    const statusNames = ["Applied", "Screening", "Interview", "Offer", "Rejected"];
    const statusCounts = statusNames.map((name) => ({
      status: name,
      count: applicationsByStatus.find((item) => item._id === name)?.count || 0,
    }));

    const twelveMonthTrend = [];
    for (let offset = 11; offset >= 0; offset -= 1) {
      const date = new Date(now);
      date.setUTCMonth(date.getUTCMonth() - offset);
      date.setUTCDate(1);
      const key = toMonthKey(date);
      const monthRecord = monthlyApplications.find((item) =>
        `${item._id.year}-${String(item._id.month).padStart(2, "0")}` === key,
      );
      twelveMonthTrend.push({
        month: date.toLocaleString("en", { month: "short", timeZone: "UTC" }),
        count: monthRecord?.count || 0,
      });
    }

    const completedSessions = interviewSessions.filter(
      (session) => session.status === "Completed",
    );
    const scoreSamples = completedSessions.flatMap((session) =>
      session.questions
        .filter((question) => question.evaluation)
        .map((question) => {
          const evaluation = question.evaluation;
          return (
            (evaluation.relevance +
              evaluation.correctness +
              evaluation.clarity +
              evaluation.completeness) /
            4
          );
        }),
    );
    const overallInterviewPerformance = scoreSamples.length
      ? Number((scoreSamples.reduce((sum, score) => sum + score, 0) / scoreSamples.length).toFixed(1))
      : null;

    const interviewTrend = completedSessions
      .slice()
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
      .map((session) => {
        const evaluations = session.questions
          .filter((question) => question.evaluation)
          .map((question) => {
            const evaluation = question.evaluation;
            return (
              (evaluation.relevance +
                evaluation.correctness +
                evaluation.clarity +
                evaluation.completeness) /
              4
            );
          });
        return {
          date: new Date(session.createdAt).toLocaleDateString("en", {
            month: "short",
            day: "numeric",
            timeZone: "UTC",
          }),
          score: evaluations.length
            ? Number((evaluations.reduce((sum, score) => sum + score, 0) / evaluations.length).toFixed(1))
            : null,
        };
      })
      .filter((item) => item.score !== null);

    const latestSkillAnalysis = recentSkillAnalyses[0] || null;
    const skillGapSummary = latestSkillAnalysis
      ? {
          matchPercentage: latestSkillAnalysis.matchPercentage,
          candidateSkillCount: latestSkillAnalysis.candidateSkills.length,
          requiredSkillCount: latestSkillAnalysis.requiredSkills.length,
          matchingSkillCount: latestSkillAnalysis.matchingSkills.length,
          missingSkillCount: latestSkillAnalysis.missingSkills.length,
        }
      : null;

    return res.status(200).json({
      success: true,
      message: "Career dashboard retrieved successfully.",
      data: {
        metrics: {
          totalApplications,
          applicationsInProgress: inProgressCount,
          interviewsScheduled: scheduledInterviewCount,
          offersReceived: offeredCount,
          rejectedApplications: rejectedCount,
          overallInterviewPerformance,
        },
        charts: {
          applicationsByStatus: statusCounts,
          monthlyApplications: twelveMonthTrend,
          interviewPerformanceTrend: interviewTrend,
          skillGapOverview: skillGapSummary
            ? [
                { name: "Matching", count: skillGapSummary.matchingSkillCount },
                { name: "Missing", count: skillGapSummary.missingSkillCount },
              ]
            : [],
        },
        sections: {
          recentApplications,
          upcomingInterviews: upcomingApplications,
          recentInterviewSessions: interviewSessions.slice(0, 5),
          recentSkillGapAnalyses: recentSkillAnalyses,
          skillGapSummary,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getDashboard };