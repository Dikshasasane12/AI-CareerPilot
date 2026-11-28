const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema({
  weekNumber: { type: Number, required: true, min: 1 },
  topics: { type: [String], default: [] },
  objectives: { type: [String], default: [] },
  assignments: { type: [String], default: [] },
  projectTasks: { type: [String], default: [] },
  expectedOutcomes: { type: [String], default: [] },
  completed: { type: Boolean, default: false },
}, { _id: true });

const phaseSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 150 },
  description: { type: String, trim: true, maxlength: 3000, default: "" },
  estimatedTime: { type: String, trim: true, maxlength: 100, default: "" },
  topics: { type: [String], default: [] },
  technologies: { type: [String], default: [] },
  exercises: { type: [String], default: [] },
  miniProjects: { type: [String], default: [] },
  completionCriteria: { type: [String], default: [] },
  completed: { type: Boolean, default: false },
}, { _id: true });

const roadmapSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  targetRole: { type: String, required: true, trim: true, maxlength: 150 },
  educationLevel: { type: String, trim: true, maxlength: 200, default: "" },
  currentSkills: { type: [String], default: [] },
  experienceLevel: { type: String, trim: true, maxlength: 100, default: "" },
  weeklyLearningHours: { type: Number, min: 1, max: 100, default: 5 },
  existingProjects: { type: [String], default: [] },
  preferredLearningApproach: { type: String, trim: true, maxlength: 100, default: "" },
  currentKnowledgeLevel: { type: String, trim: true, maxlength: 100, default: "" },
  currentAssessment: { type: String, trim: true, maxlength: 5000, default: "" },
  skillsRequired: { type: [String], default: [] },
  phases: { type: [phaseSchema], default: [] },
  weeklyTasks: { type: [taskSchema], default: [] },
  majorProjects: { type: [String], default: [] },
  interviewPreparation: { type: [String], default: [] },
  learningResources: { type: [mongoose.Schema.Types.Mixed], default: [] },
  progressPercent: { type: Number, min: 0, max: 100, default: 0 },
  revisionCount: { type: Number, min: 0, default: 0 },
}, { timestamps: true });

roadmapSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("CareerRoadmap", roadmapSchema);
