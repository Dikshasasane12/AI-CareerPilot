const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validationMiddleware");
const { deleteRoadmap, generateAndSave, getHistory, getRoadmap, idRules, revise, roadmapLimiter, roadmapRules, updateProgress } = require("../controllers/careerRoadmapController");

const router = express.Router();
router.use(protect);
router.post("/generate", roadmapLimiter, roadmapRules, validateRequest, generateAndSave);
router.get("/history", getHistory);
router.get("/:id", idRules, validateRequest, getRoadmap);
router.post("/:id/revise", idRules, roadmapLimiter, validateRequest, revise);
router.patch("/:id/progress", idRules, validateRequest, updateProgress);
router.delete("/:id", idRules, validateRequest, deleteRoadmap);
module.exports = router;
