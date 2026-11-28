const { body, param } = require("express-validator");
const rateLimit = require("express-rate-limit");
const JobAnalysis = require("../models/JobAnalysis");
const { analyzeJobDescription } = require("../services/jobAnalyzerService");

const analyzeRules = [
  body("jobTitle").trim().isLength({ min: 2, max: 150 }).withMessage("Job title must contain 2 to 150 characters."),
  body("companyName").optional({ values: "falsy" }).trim().isLength({ max: 150 }).withMessage("Company name cannot exceed 150 characters."),
  body("jobDescription").trim().isLength({ min: 40, max: 50000 }).withMessage("Job description must contain 40 to 50000 characters."),
];

const jobAnalysisIdRule = [
  param("id").isMongoId().withMessage("Invalid job analysis ID."),
];

const jobAnalysisLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many job-analysis requests. Try again later.",
    errors: [],
  },
});

async function analyzeAndSave(req, res, next) {
  try {
    const input = {
      jobTitle: req.body.jobTitle.trim(),
      companyName: (req.body.companyName || "").trim(),
      jobDescription: req.body.jobDescription.trim(),
    };
    const analysis = await analyzeJobDescription(input);
    const saved = await JobAnalysis.create({
      user: req.user._id,
      ...input,
      ...analysis,
    });

    return res.status(201).json({
      success: true,
      message: "Job analysis completed and saved.",
      data: { analysis: saved.toJSON() },
    });
  } catch (error) {
    return next(error);
  }
}

async function getAnalyses(req, res, next) {
  try {
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
    const skip = (page - 1) * limit;

    const [analyses, total] = await Promise.all([
      JobAnalysis.find({ user: req.user._id }).sort({ createdAt: -1 }).skip(skip).limit(limit),
      JobAnalysis.countDocuments({ user: req.user._id }),
    ]);

    return res.status(200).json({
      success: true,
      message: "Job analyses retrieved successfully.",
      data: {
        analyses,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function getAnalysis(req, res, next) {
  try {
    const analysis = await JobAnalysis.findOne({ _id: req.params.id, user: req.user._id });
    if (!analysis) {
      return res.status(404).json({
        success: false,
        message: "Job analysis not found.",
        errors: [],
      });
    }

    return res.status(200).json({
      success: true,
      message: "Job analysis retrieved successfully.",
      data: { analysis },
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteAnalysis(req, res, next) {
  try {
    const deleted = await JobAnalysis.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Job analysis not found.",
        errors: [],
      });
    }

    return res.status(200).json({
      success: true,
      message: "Job analysis deleted successfully.",
      data: { deletedId: deleted._id },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  analyzeAndSave,
  analyzeRules,
  deleteAnalysis,
  getAnalyses,
  getAnalysis,
  jobAnalysisIdRule,
  jobAnalysisLimiter,
};