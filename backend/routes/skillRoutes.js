const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validationMiddleware");
const {
  analyzeAndSave,
  analyzeRules,
  deleteAnalysis,
  getAnalysis,
  getHistory,
  idRules,
  skillGapLimiter,
} = require("../controllers/skillController");

const router = express.Router();

router.use(protect);
router.post("/analyze", skillGapLimiter, analyzeRules, validateRequest, analyzeAndSave);
router.get("/history", getHistory);
router.get("/:id", idRules, validateRequest, getAnalysis);
router.delete("/:id", idRules, validateRequest, deleteAnalysis);

module.exports = router;
