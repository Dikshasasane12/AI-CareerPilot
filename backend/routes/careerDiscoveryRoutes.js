const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validationMiddleware");
const { compare, getCareers, getSaved, recommend, recommendationLimiter, removeSaved, saveCareer, saveRules, savedIdRules } = require("../controllers/careerDiscoveryController");

const router = express.Router();
router.use(protect);
router.get("/careers", getCareers);
router.post("/recommend", recommendationLimiter, validateRequest, recommend);
router.get("/compare/:first/:second", compare);
router.post("/saved", recommendationLimiter, saveRules, validateRequest, saveCareer);
router.get("/saved", getSaved);
router.delete("/saved/:id", savedIdRules, validateRequest, removeSaved);
module.exports = router;
