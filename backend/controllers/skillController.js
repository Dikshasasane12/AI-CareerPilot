const { body, param } = require("express-validator");
const rateLimit = require("express-rate-limit");
const SkillGapAnalysis = require("../models/SkillGapAnalysis");
const { analyzeResumeAndJob } = require("../services/skillGapService");

const analyzeRules = [
  body("jobTitle").optional({ values: "falsy" }).trim().isLength({ max: 150 }).withMessage("Job title cannot exceed 150 characters."),
  body("resumeText").trim().isLength({ min: 40, max: 30000 }).withMessage("Resume text must contain 40 to 30000 characters."),
  body("jobDescription").trim().isLength({ min: 40, max: 50000 }).withMessage("Job description must contain 40 to 50000 characters."),
];

const idRules = [param("id").isMongoId().withMessage("Invalid skill gap analysis ID.")];

const skillGapLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many skill-gap requests. Try again later.",
    errors: [],
  },
});

async function analyzeAndSave(req, res, next) {
  try {
    const input = {
      jobTitle: (req.body.jobTitle || "").trim(),
      resumeText: req.body.resumeText.trim(),
      jobDescription: req.body.jobDescription.trim(),
    };
    const analysis = await analyzeResumeAndJob(input);
    const saved = await SkillGapAnalysis.create({
      user: req.user._id,
      ...input,
      ...analysis,
    });

    return res.status(201).json({
      success: true,
      message: "Skill gap analysis completed and saved.",
      data: { analysis: saved.toJSON() },
    });
  } catch (error) {
    return next(error);
  }
}

async function getHistory(req, res, next) {
  try {
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
    const skip = (page - 1) * limit;
    const [analyses, total] = await Promise.all([
      SkillGapAnalysis.find({ user: req.user._id }).sort({ createdAt: -1 }).skip(skip).limit(limit),
      SkillGapAnalysis.countDocuments({ user: req.user._id }),
    ]);
    return res.status(200).json({
      success: true,
      message: "Skill gap history retrieved successfully.",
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
    const analysis = await SkillGapAnalysis.findOne({ _id: req.params.id, user: req.user._id });
    if (!analysis) {
      return res.status(404).json({
        success: false,
        message: "Skill gap analysis not found.",
        errors: [],
      });
    }
    return res.status(200).json({
      success: true,
      message: "Skill gap analysis retrieved successfully.",
      data: { analysis },
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteAnalysis(req, res, next) {
  try {
    const deleted = await SkillGapAnalysis.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Skill gap analysis not found.",
        errors: [],
      });
    }
    return res.status(200).json({
      success: true,
      message: "Skill gap analysis deleted successfully.",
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
  getAnalysis,
  getHistory,
  idRules,
  skillGapLimiter,
};
