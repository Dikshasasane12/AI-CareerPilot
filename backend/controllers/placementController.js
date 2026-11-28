const { body, param } = require("express-validator");
const rateLimit = require("express-rate-limit");
const PlacementAssessment = require("../models/PlacementAssessment");
const { calculatePlacementReadiness, explainPlacementAssessment } = require("../services/placementService");

const assessmentRules = [
  body("targetRole").trim().isLength({ min: 2, max: 150 }).withMessage("Target role must contain 2 to 150 characters."),
  body("currentSkills").optional().isArray({ max: 100 }),
  body("projects").optional().isArray({ max: 100 }),
  body("problemSolvingEvidence").optional().isArray({ max: 100 }),
  body("resumeText").optional({ values: "falsy" }).trim().isLength({ max: 30000 }),
  body("interviewPractice").optional().isArray({ max: 100 }),
  body("communicationEvidence").optional().isArray({ max: 100 }),
];
const idRules = [param("id").isMongoId().withMessage("Invalid placement assessment ID.")];
const assessmentLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false, message: { success: false, message: "Too many placement assessment requests. Try again later.", errors: [] } });

async function assess(req, res, next) {
  try {
    const input = {
      targetRole: req.body.targetRole.trim(),
      currentSkills: Array.isArray(req.body.currentSkills) ? req.body.currentSkills : req.user.skills || [],
      projects: Array.isArray(req.body.projects) ? req.body.projects : [],
      problemSolvingEvidence: Array.isArray(req.body.problemSolvingEvidence) ? req.body.problemSolvingEvidence : [],
      resumeText: req.body.resumeText?.trim() || "",
      interviewPractice: Array.isArray(req.body.interviewPractice) ? req.body.interviewPractice : [],
      communicationEvidence: Array.isArray(req.body.communicationEvidence) ? req.body.communicationEvidence : [],
      roleAlignmentEvidence: req.body.roleAlignmentEvidence?.trim() || "",
      knowledgeLevel: req.body.knowledgeLevel?.trim() || "",
    };
    const result = calculatePlacementReadiness(input);
    let explanation = "";
    try {
      const aiResult = await explainPlacementAssessment(input, result);
      explanation = aiResult.explanation;
      if (aiResult.nextActions?.length) result.nextActions = aiResult.nextActions;
    } catch (error) { explanation = "AI explanation is temporarily unavailable. The deterministic score remains available."; }
    const saved = await PlacementAssessment.create({
      user: req.user._id,
      targetRole: input.targetRole,
      input,
      ...result,
      explanation,
    });
    res.status(201).json({ success: true, message: "Placement readiness assessment completed.", data: { assessment: saved } });
  } catch (error) { next(error); }
}

async function getHistory(req, res, next) {
  try {
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
    const [assessments, total] = await Promise.all([
      PlacementAssessment.find({ user: req.user._id }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      PlacementAssessment.countDocuments({ user: req.user._id }),
    ]);
    res.status(200).json({ success: true, message: "Placement assessment history retrieved.", data: { assessments, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
  } catch (error) { next(error); }
}

async function getAssessment(req, res, next) {
  try {
    const assessment = await PlacementAssessment.findOne({ _id: req.params.id, user: req.user._id });
    if (!assessment) return res.status(404).json({ success: false, message: "Placement assessment not found.", errors: [] });
    res.status(200).json({ success: true, message: "Placement assessment retrieved.", data: { assessment } });
  } catch (error) { next(error); }
}

async function deleteAssessment(req, res, next) {
  try {
    const deleted = await PlacementAssessment.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!deleted) return res.status(404).json({ success: false, message: "Placement assessment not found.", errors: [] });
    res.status(200).json({ success: true, message: "Placement assessment deleted.", data: { deletedId: deleted._id } });
  } catch (error) { next(error); }
}

module.exports = { assess, assessmentLimiter, assessmentRules, deleteAssessment, getAssessment, getHistory, idRules };
