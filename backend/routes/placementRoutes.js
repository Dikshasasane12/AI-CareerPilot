const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validationMiddleware");
const { assess, assessmentLimiter, assessmentRules, deleteAssessment, getAssessment, getHistory, idRules } = require("../controllers/placementController");

const router = express.Router();
router.use(protect);
router.post("/assess", assessmentLimiter, assessmentRules, validateRequest, assess);
router.get("/history", getHistory);
router.get("/:id", idRules, validateRequest, getAssessment);
router.delete("/:id", idRules, validateRequest, deleteAssessment);
module.exports = router;
