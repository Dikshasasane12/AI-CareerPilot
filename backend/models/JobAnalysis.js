const mongoose = require("mongoose");

const jobAnalysisSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    jobTitle: { type: String, required: true, trim: true, maxlength: 150 },
    companyName: { type: String, trim: true, maxlength: 150, default: "" },
    jobDescription: { type: String, required: true, trim: true, maxlength: 50000 },
    requiredSkills: { type: [String], default: [] },
    responsibilities: { type: [String], default: [] },
    experienceRequirements: { type: String, trim: true, maxlength: 3000, default: "" },
    summary: { type: String, trim: true, maxlength: 5000, default: "" },
    importantKeywords: { type: [String], default: [] },
  },
  { timestamps: true },
);

jobAnalysisSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("JobAnalysis", jobAnalysisSchema);