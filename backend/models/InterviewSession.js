const mongoose = require("mongoose");

const evaluationSchema = new mongoose.Schema(
  {
    relevance: { type: Number, min: 0, max: 10, default: null },
    correctness: { type: Number, min: 0, max: 10, default: null },
    clarity: { type: Number, min: 0, max: 10, default: null },
    completeness: { type: Number, min: 0, max: 10, default: null },
    answerStructure: { type: Number, min: 0, max: 10, default: undefined },
    strengths: { type: [String], default: [] },
    improvements: { type: [String], default: [] },
    suggestedAnswerPoints: { type: [String], default: [] },
    suggestedAnswer: { type: String, trim: true, maxlength: 3000, default: undefined },
  },
  { _id: false },
);

const interviewQuestionSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, trim: true, maxlength: 1000 },
    category: { type: String, enum: ["Technical", "Behavioral"], required: true },
    answer: { type: String, trim: true, maxlength: 10000, default: "" },
    status: {
      type: String,
      enum: ["Pending", "Answered", "Skipped"],
      default: undefined,
    },
    evaluation: { type: evaluationSchema, default: null },
  },
  { _id: true },
);

const performanceReportSchema = new mongoose.Schema(
  {
    overallScore: { type: Number, min: 0, max: 10 },
    technicalKnowledgeScore: { type: Number, min: 0, max: 10 },
    answerRelevanceScore: { type: Number, min: 0, max: 10 },
    communicationClarityScore: { type: Number, min: 0, max: 10 },
    answerStructureScore: { type: Number, min: 0, max: 10 },
    summary: { type: String, trim: true, maxlength: 3000 },
    strengths: { type: [String], default: [] },
    areasForImprovement: { type: [String], default: [] },
    recommendedTopics: { type: [String], default: [] },
  },
  { _id: false },
);

const interviewSessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    mode: { type: String, enum: ["practice", "live"], default: "practice" },
    jobRole: { type: String, required: true, trim: true, maxlength: 150 },
    experienceLevel: {
      type: String,
      enum: ["Fresher", "Junior", "Mid-level", "Senior", "Lead"],
      required: true,
    },
    interviewType: { type: String, enum: ["Technical", "Behavioral", "Mixed"], required: true },
    difficulty: {
      type: String,
      enum: ["Beginner", "Intermediate", "Advanced"],
      default: undefined,
    },
    durationMinutes: { type: Number, enum: [15, 30, 45, 60], default: undefined },
    startedAt: { type: Date, default: undefined },
    pausedAt: { type: Date, default: undefined },
    pausedDurationSeconds: { type: Number, min: 0, default: undefined },
    elapsedSeconds: { type: Number, min: 0, default: undefined },
    completedAt: { type: Date, default: undefined },
    questions: { type: [interviewQuestionSchema], default: [] },
    status: { type: String, enum: ["Generated", "In Progress", "Paused", "Completed"], default: "Generated" },
    performanceSummary: { type: String, trim: true, maxlength: 3000, default: "" },
    performanceReport: { type: performanceReportSchema, default: undefined },
  },
  { timestamps: true },
);

interviewSessionSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("InterviewSession", interviewSessionSchema);