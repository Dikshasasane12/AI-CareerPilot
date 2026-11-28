const { body, param } = require("express-validator");
const rateLimit = require("express-rate-limit");
const SavedCareerPath = require("../models/SavedCareerPath");
const {
  CAREERS,
  explainCareerComparison,
  explainCareerRecommendation,
  findCareer,
  recommendCareers,
} = require("../services/careerDiscoveryService");

const recommendationLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false, message: { success: false, message: "Too many career discovery requests. Try again later.", errors: [] } });
const saveRules = [
  body("careerSlug").trim().isLength({ min: 2, max: 150 }).withMessage("A valid career slug is required."),
];
const savedIdRules = [param("id").isMongoId().withMessage("Invalid saved career ID.")];

function careerInput(req) {
  return {
    areasOfInterest: Array.isArray(req.body.areasOfInterest) ? req.body.areasOfInterest : req.user.careerInterests || [],
    currentSkills: Array.isArray(req.body.currentSkills) ? req.body.currentSkills : req.user.skills || [],
    educationLevel: req.body.educationLevel?.trim() || req.user.education || "",
    experienceLevel: req.body.experienceLevel?.trim() || req.user.experienceLevel || "",
    preferredTechnologies: Array.isArray(req.body.preferredTechnologies) ? req.body.preferredTechnologies : [],
    careerGoals: req.body.careerGoals?.trim() || "",
    areasToExplore: Array.isArray(req.body.areasToExplore) ? req.body.areasToExplore : [],
  };
}

function getCareers(req, res) {
  res.status(200).json({ success: true, message: "Career paths retrieved.", data: { careers: CAREERS } });
}

async function recommend(req, res, next) {
  try {
    const input = careerInput(req);
    const recommendations = recommendCareers(input).slice(0, 8);
    const withExplanation = [];
    for (const career of recommendations.slice(0, 3)) {
      let explanation = { why: "", nextSteps: [], projectIdeas: career.projects };
      try { explanation = await explainCareerRecommendation(career, input); } catch (error) {
        explanation = { why: "AI explanation is temporarily unavailable. This recommendation and match score use deterministic career matching.", nextSteps: [], projectIdeas: career.projects };
      }
      withExplanation.push({ ...career, ...explanation });
    }
    res.status(200).json({ success: true, message: "Career recommendations generated.", data: { recommendations: [...withExplanation, ...recommendations.slice(3)], input } });
  } catch (error) { next(error); }
}

async function compare(req, res, next) {
  try {
    const first = findCareer(req.params.first);
    const second = findCareer(req.params.second);
    if (!first || !second) return res.status(404).json({ success: false, message: "One or both career paths were not found.", errors: [] });
    let explanation = { summary: "", similarities: [], differences: [], transitionAdvice: [] };
    try { explanation = await explainCareerComparison(first, second); } catch (error) {
      explanation = { summary: "AI comparison is temporarily unavailable. The shared-skill and career data comparison remains available.", similarities: [], differences: [], transitionAdvice: [] };
    }
    const sharedSkills = first.requiredSkills.filter((skill) => second.requiredSkills.some((item) => item.toLowerCase() === skill.toLowerCase()));
    res.status(200).json({ success: true, message: "Career comparison completed.", data: { first, second, sharedSkills, explanation } });
  } catch (error) { next(error); }
}

async function saveCareer(req, res, next) {
  try {
    const career = findCareer(req.body.careerSlug);
    if (!career) return res.status(404).json({ success: false, message: "Career path not found.", errors: [] });
    const saved = await SavedCareerPath.findOneAndUpdate(
      { user: req.user._id, careerSlug: career.slug },
      { $set: { careerTitle: career.title, matchScore: Number(req.body.matchScore) || 0, careerData: career } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    res.status(200).json({ success: true, message: "Career path saved.", data: { saved } });
  } catch (error) { next(error); }
}

async function getSaved(req, res, next) {
  try {
    const saved = await SavedCareerPath.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.status(200).json({ success: true, message: "Saved career paths retrieved.", data: { saved } });
  } catch (error) { next(error); }
}

async function removeSaved(req, res, next) {
  try {
    const deleted = await SavedCareerPath.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!deleted) return res.status(404).json({ success: false, message: "Saved career path not found.", errors: [] });
    res.status(200).json({ success: true, message: "Saved career path removed.", data: { deletedId: deleted._id } });
  } catch (error) { next(error); }
}

module.exports = { compare, getCareers, getSaved, recommend, recommendationLimiter, removeSaved, saveCareer, saveRules, savedIdRules };
