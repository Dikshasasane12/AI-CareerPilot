const mongoose = require("mongoose");

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  score: { type: Number, required: true, min: 0, max: 100 },
  weight: { type: Number, required: true, min: 0, max: 100 },
  contribution: { type: Number, required: true, min: 0, max: 100 },
  evidenceStatus: { type: String, enum: ["provided", "partial", "missing"], required: true },
  explanation: { type: String, trim: true, maxlength: 1000, default: "" },
}, { _id: false });

const assessmentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  targetRole: { type: String, required: true, trim: true, maxlength: 150 },
  input: { type: mongoose.Schema.Types.Mixed, default: {} },
  overallScore: { type: Number, required: true, min: 0, max: 100 },
  readinessLevel: { type: String, enum: ["Needs Preparation", "Developing", "Nearly Ready", "Strong Preparation"], required: true },
  categories: { type: [categorySchema], default: [] },
  strongAreas: { type: [String], default: [] },
  improvementAreas: { type: [String], default: [] },
  missingEvidence: { type: [String], default: [] },
  nextActions: { type: [String], default: [] },
  explanation: { type: String, trim: true, maxlength: 5000, default: "" },
}, { timestamps: true });

assessmentSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("PlacementAssessment", assessmentSchema);
