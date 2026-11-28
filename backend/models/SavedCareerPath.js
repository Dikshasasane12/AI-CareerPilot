const mongoose = require("mongoose");

const savedCareerSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  careerTitle: { type: String, required: true, trim: true, maxlength: 150 },
  careerSlug: { type: String, required: true, trim: true, lowercase: true, maxlength: 150 },
  matchScore: { type: Number, min: 0, max: 100, default: 0 },
  careerData: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

savedCareerSchema.index({ user: 1, careerSlug: 1 }, { unique: true });
savedCareerSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("SavedCareerPath", savedCareerSchema);
