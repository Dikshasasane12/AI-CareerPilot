const mongoose = require("mongoose");

const savedJobSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    provider: { type: String, enum: ["jobsforce-india"], required: true },
    externalJobId: { type: String, required: true, trim: true, maxlength: 200 },
    jobTitle: { type: String, required: true, trim: true, maxlength: 150 },
    companyName: { type: String, trim: true, maxlength: 150, default: "" },
    jobLocation: { type: String, trim: true, maxlength: 200, default: "" },
    jobType: { type: String, enum: ["full-time", "part-time", "internship", "contract", "temporary", null], default: null },
    workMode: { type: String, enum: ["remote", "hybrid", "onsite", null], default: null },
    experienceLabel: { type: String, trim: true, maxlength: 100, default: null },
    salaryLabel: { type: String, trim: true, maxlength: 150, default: null },
    summary: { type: String, trim: true, maxlength: 1000, default: "" },
    sourceUrl: { type: String, required: true, trim: true, maxlength: 2048 },
    applyUrl: { type: String, required: true, trim: true, maxlength: 2048 },
    postedDate: { type: Date, default: null },
    validThrough: { type: Date, default: null },
  },
  { timestamps: true },
);

savedJobSchema.index({ user: 1, provider: 1, externalJobId: 1 }, { unique: true });
savedJobSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("SavedJob", savedJobSchema);
