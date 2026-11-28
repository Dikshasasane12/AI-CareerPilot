const mongoose = require("mongoose");

const roadmapSchema = new mongoose.Schema(
  {
    topic: { type: String, required: true, trim: true, maxlength: 100 },
    priority: { type: String, enum: ["High", "Medium", "Low"], default: "Medium" },
    estimatedDuration: { type: String, trim: true, maxlength: 100, default: "" },
  },
  { _id: true },
);

const skillGapAnalysisSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    jobTitle: { type: String, trim: true, maxlength: 150, default: "" },
    resumeText: { type: String, required: true, trim: true, maxlength: 30000 },
    jobDescription: { type: String, required: true, trim: true, maxlength: 50000 },
    candidateSkills: { type: [String], default: [] },
    requiredSkills: { type: [String], default: [] },
    matchingSkills: { type: [String], default: [] },
    missingSkills: { type: [String], default: [] },
    additionalSkills: { type: [String], default: [] },
    matchPercentage: { type: Number, min: 0, max: 100, default: 0 },
    learningRoadmap: { type: [roadmapSchema], default: [] },
  },
  { timestamps: true },
);

skillGapAnalysisSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("SkillGapAnalysis", skillGapAnalysisSchema);
