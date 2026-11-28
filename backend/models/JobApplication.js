const mongoose = require("mongoose");

const jobApplicationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    companyName: { type: String, required: true, trim: true, maxlength: 150 },
    jobTitle: { type: String, required: true, trim: true, maxlength: 150 },
    jobDescription: { type: String, trim: true, maxlength: 50000, default: "" },
    jobLocation: { type: String, trim: true, maxlength: 150, default: "" },
    jobType: {
      type: String,
      enum: ["Full-time", "Part-time", "Contract", "Internship", "Temporary", "Remote", "Hybrid", "On-site"],
      default: "Full-time",
    },
    applicationDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ["Applied", "Screening", "Interview", "Offer", "Rejected"],
      default: "Applied",
    },
    jobUrl: { type: String, trim: true, maxlength: 2048, default: "" },
    sourceProvider: { type: String, enum: ["jobsforce-india"], default: undefined },
    sourceJobId: { type: String, trim: true, maxlength: 200, default: undefined },
    sourceUrl: { type: String, trim: true, maxlength: 2048, default: "" },
    salary: { type: String, trim: true, maxlength: 100, default: "" },
    notes: { type: String, trim: true, maxlength: 5000, default: "" },
    interviewDate: { type: Date, default: null },
  },
  { timestamps: true },
);

jobApplicationSchema.index({ user: 1, applicationDate: -1 });
jobApplicationSchema.index({ user: 1, status: 1 });
jobApplicationSchema.index({ user: 1, companyName: 1, jobTitle: 1 });
jobApplicationSchema.index(
  { user: 1, sourceProvider: 1, sourceJobId: 1 },
  { unique: true, partialFilterExpression: { sourceJobId: { $type: "string" } } },
);

module.exports = mongoose.model("JobApplication", jobApplicationSchema);