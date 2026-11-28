const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validationMiddleware");
const {
  analyzeAndSave,
  analyzeRules,
  deleteAnalysis,
  getAnalyses,
  getAnalysis,
  jobAnalysisIdRule,
  jobAnalysisLimiter,
} = require("../controllers/jobController");

const router = express.Router();

router.use(protect);
router.post("/analyze", jobAnalysisLimiter, analyzeRules, validateRequest, analyzeAndSave);
router.get("/", getAnalyses);
router.get("/:id", jobAnalysisIdRule, validateRequest, getAnalysis);
router.delete("/:id", jobAnalysisIdRule, validateRequest, deleteAnalysis);

module.exports = router;