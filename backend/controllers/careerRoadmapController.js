const { body, param } = require("express-validator");
const rateLimit = require("express-rate-limit");
const CareerRoadmap = require("../models/CareerRoadmap");
const { generateRoadmap } = require("../services/careerRoadmapService");

const roadmapRules = [
  body("targetRole").trim().isLength({ min: 2, max: 150 }).withMessage("Target role must contain 2 to 150 characters."),
  body("educationLevel").optional({ values: "falsy" }).trim().isLength({ max: 200 }),
  body("currentSkills").optional().isArray({ max: 100 }),
  body("experienceLevel").optional({ values: "falsy" }).trim().isLength({ max: 100 }),
  body("weeklyLearningHours").optional().isInt({ min: 1, max: 100 }).toInt(),
  body("existingProjects").optional().isArray({ max: 100 }),
  body("preferredLearningApproach").optional({ values: "falsy" }).trim().isLength({ max: 100 }),
  body("currentKnowledgeLevel").optional({ values: "falsy" }).trim().isLength({ max: 100 }),
];
const idRules = [param("id").isMongoId().withMessage("Invalid career roadmap ID.")];
const roadmapLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false, message: { success: false, message: "Too many roadmap requests. Try again later.", errors: [] } });

function inputFromBody(body) {
  return {
    targetRole: body.targetRole.trim(),
    educationLevel: body.educationLevel?.trim() || "",
    currentSkills: Array.isArray(body.currentSkills) ? body.currentSkills.map(String).map((item) => item.trim()).filter(Boolean).slice(0, 100) : [],
    experienceLevel: body.experienceLevel?.trim() || "",
    weeklyLearningHours: Number(body.weeklyLearningHours) || 5,
    existingProjects: Array.isArray(body.existingProjects) ? body.existingProjects.map(String).map((item) => item.trim()).filter(Boolean).slice(0, 100) : [],
    preferredLearningApproach: body.preferredLearningApproach?.trim() || "",
    currentKnowledgeLevel: body.currentKnowledgeLevel?.trim() || "",
  };
}

async function generateAndSave(req, res, next) {
  try {
    const input = inputFromBody(req.body);
    const roadmap = await generateRoadmap(input);
    const saved = await CareerRoadmap.create({ user: req.user._id, ...input, ...roadmap });
    res.status(201).json({ success: true, message: "Career roadmap generated and saved.", data: { roadmap: saved } });
  } catch (error) { next(error); }
}

async function revise(req, res, next) {
  try {
    const existing = await CareerRoadmap.findOne({ _id: req.params.id, user: req.user._id });
    if (!existing) return res.status(404).json({ success: false, message: "Career roadmap not found.", errors: [] });
    const input = {
      targetRole: req.body.targetRole?.trim() || existing.targetRole,
      educationLevel: req.body.educationLevel?.trim() || existing.educationLevel,
      currentSkills: Array.isArray(req.body.currentSkills) ? req.body.currentSkills : existing.currentSkills,
      experienceLevel: req.body.experienceLevel?.trim() || existing.experienceLevel,
      weeklyLearningHours: Number(req.body.weeklyLearningHours) || existing.weeklyLearningHours,
      existingProjects: Array.isArray(req.body.existingProjects) ? req.body.existingProjects : existing.existingProjects,
      preferredLearningApproach: req.body.preferredLearningApproach?.trim() || existing.preferredLearningApproach,
      currentKnowledgeLevel: req.body.currentKnowledgeLevel?.trim() || existing.currentKnowledgeLevel,
      previousRoadmap: existing.toObject(),
    };
    const revised = await generateRoadmap(input, true);
    Object.assign(existing, input, revised, { revisionCount: existing.revisionCount + 1, progressPercent: 0 });
    await existing.save();
    res.status(200).json({ success: true, message: "Career roadmap revised.", data: { roadmap: existing } });
  } catch (error) { next(error); }
}

async function getHistory(req, res, next) {
  try {
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
    const [roadmaps, total] = await Promise.all([
      CareerRoadmap.find({ user: req.user._id }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      CareerRoadmap.countDocuments({ user: req.user._id }),
    ]);
    res.status(200).json({ success: true, message: "Career roadmap history retrieved.", data: { roadmaps, pagination: { page, limit, total, pages: Math.ceil(total / limit) } } });
  } catch (error) { next(error); }
}

async function getRoadmap(req, res, next) {
  try {
    const roadmap = await CareerRoadmap.findOne({ _id: req.params.id, user: req.user._id });
    if (!roadmap) return res.status(404).json({ success: false, message: "Career roadmap not found.", errors: [] });
    res.status(200).json({ success: true, message: "Career roadmap retrieved.", data: { roadmap } });
  } catch (error) { next(error); }
}

async function updateProgress(req, res, next) {
  try {
    const roadmap = await CareerRoadmap.findOne({ _id: req.params.id, user: req.user._id });
    if (!roadmap) return res.status(404).json({ success: false, message: "Career roadmap not found.", errors: [] });
    if (Array.isArray(req.body.completedTasks)) {
      const completedIds = new Set(req.body.completedTasks.map(String));
      roadmap.weeklyTasks.forEach((task) => { task.completed = completedIds.has(String(task._id)); });
    }
    if (Array.isArray(req.body.completedPhases)) {
      const completedIds = new Set(req.body.completedPhases.map(String));
      roadmap.phases.forEach((phase) => { phase.completed = completedIds.has(String(phase._id)); });
    }
    const total = roadmap.weeklyTasks.length + roadmap.phases.length;
    const completed = roadmap.weeklyTasks.filter((item) => item.completed).length + roadmap.phases.filter((item) => item.completed).length;
    roadmap.progressPercent = total ? Math.round(completed * 100 / total) : 0;
    await roadmap.save();
    res.status(200).json({ success: true, message: "Roadmap progress updated.", data: { roadmap } });
  } catch (error) { next(error); }
}

async function deleteRoadmap(req, res, next) {
  try {
    const deleted = await CareerRoadmap.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!deleted) return res.status(404).json({ success: false, message: "Career roadmap not found.", errors: [] });
    res.status(200).json({ success: true, message: "Career roadmap deleted.", data: { deletedId: deleted._id } });
  } catch (error) { next(error); }
}

module.exports = { deleteRoadmap, generateAndSave, getHistory, getRoadmap, idRules, revise, roadmapLimiter, roadmapRules, updateProgress };
