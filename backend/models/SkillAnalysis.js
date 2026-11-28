const mongoose = require("mongoose");

const learningMilestoneSchema = new mongoose.Schema(
  {
    skill: { type: String, required: true, trim: true, maxlength: 60 },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    completed: { type: Boolean, default: false },
  },
  { _id: true },
);

const skillAnalysisSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    jobTitle: { type: String, trim: true, maxlength: 150, default: "" },
    existingSkills: { type: [String], default: [] },
    requiredSkills: { type: [String], default: [] },
    matchingSkills: { type: [String], default: [] },
    missingSkills: { type: [String], default: [] },
    matchPercentage: { type: Number, min: 0, max: 100, default: 0 },
    learningRoadmap: { type: [learningMilestoneSchema], default: [] },
  },
  { timestamps: true },
);

skillAnalysisSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("SkillAnalysis", skillAnalysisSchema);
