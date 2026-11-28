const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validationMiddleware");
const {
  answerRules,
  completeSession,
  deleteSession,
  generateRules,
  generateSession,
  getHistory,
  getSession,
  interviewLimiter,
  sessionIdRules,
  submitAnswer,
} = require("../controllers/interviewController");
const {
  completeLiveSession,
  generateNextLiveQuestion,
  liveAnswerRules,
  liveInterviewLimiter,
  liveQuestionRules,
  liveSessionIdRules,
  liveStartRules,
  pauseLiveSession,
  resumeLiveSession,
  skipLiveQuestion,
  startLiveSession,
  submitLiveAnswer,
} = require("../controllers/liveInterviewController");

const router = express.Router();

router.use(protect);
router.post("/generate", interviewLimiter, generateRules, validateRequest, generateSession);
router.post("/:id/answer", interviewLimiter, answerRules, validateRequest, submitAnswer);
router.post("/:id/complete", interviewLimiter, sessionIdRules, validateRequest, completeSession);
router.post("/live", liveInterviewLimiter, liveStartRules, validateRequest, startLiveSession);
router.post("/:id/live/answer", liveInterviewLimiter, liveAnswerRules, validateRequest, submitLiveAnswer);
router.post("/:id/live/next", liveInterviewLimiter, liveQuestionRules, validateRequest, generateNextLiveQuestion);
router.post("/:id/live/skip", liveQuestionRules, validateRequest, skipLiveQuestion);
router.post("/:id/live/pause", liveSessionIdRules, validateRequest, pauseLiveSession);
router.post("/:id/live/resume", liveSessionIdRules, validateRequest, resumeLiveSession);
router.post("/:id/live/complete", liveInterviewLimiter, liveSessionIdRules, validateRequest, completeLiveSession);
router.get("/history", getHistory);
router.get("/:id", sessionIdRules, validateRequest, getSession);
router.delete("/:id", sessionIdRules, validateRequest, deleteSession);

module.exports = router;