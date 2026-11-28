const { body, param } = require("express-validator");
const rateLimit = require("express-rate-limit");
const InterviewSession = require("../models/InterviewSession");
const {
  evaluateInterviewAnswer,
  generateInterviewQuestions,
  generatePerformanceSummary,
} = require("../services/interviewService");

const generateRules = [
  body("jobRole").trim().isLength({ min: 2, max: 150 }).withMessage("Job role must contain 2 to 150 characters."),
  body("experienceLevel").isIn(["Fresher", "Junior", "Mid-level", "Senior", "Lead"]).withMessage("Experience level is invalid."),
  body("interviewType").isIn(["Technical", "Behavioral", "Mixed"]).withMessage("Interview type is invalid."),
  body("questionCount").isInt({ min: 1, max: 15 }).withMessage("Question count must be between 1 and 15."),
];

const sessionIdRules = [param("id").isMongoId().withMessage("Invalid interview session ID.")];

const answerRules = [
  param("id").isMongoId().withMessage("Invalid interview session ID."),
  body("questionId").isMongoId().withMessage("Invalid interview question ID."),
  body("answer").trim().isLength({ min: 20, max: 10000 }).withMessage("Answer must contain 20 to 10000 characters."),
];

const interviewLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many interview AI requests. Try again later.",
    errors: [],
  },
});

async function generateSession(req, res, next) {
  try {
    const questionCount = Number(req.body.questionCount);
    const questions = await generateInterviewQuestions({
      jobRole: req.body.jobRole.trim(),
      experienceLevel: req.body.experienceLevel,
      interviewType: req.body.interviewType,
      questionCount,
    });

    const session = await InterviewSession.create({
      user: req.user._id,
      jobRole: req.body.jobRole.trim(),
      experienceLevel: req.body.experienceLevel,
      interviewType: req.body.interviewType,
      questions,
      status: "Generated",
    });

    return res.status(201).json({
      success: true,
      message: "Interview session generated successfully.",
      data: { session },
    });
  } catch (error) {
    return next(error);
  }
}

async function submitAnswer(req, res, next) {
  try {
    const session = await InterviewSession.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Interview session not found.",
        errors: [],
      });
    }

    const question = session.questions.id(req.body.questionId);
    if (!question) {
      return res.status(404).json({
        success: false,
        message: "Interview question not found.",
        errors: [],
      });
    }
    if (question.evaluation) {
      return res.status(409).json({
        success: false,
        message: "This question answer has already been evaluated.",
        errors: [],
      });
    }

    const evaluation = await evaluateInterviewAnswer({
      jobRole: session.jobRole,
      question: question.question,
      answer: req.body.answer.trim(),
    });
    question.answer = req.body.answer.trim();
    question.evaluation = evaluation;
    session.status = "In Progress";
    await session.save();

    return res.status(200).json({
      success: true,
      message: "Answer evaluated successfully.",
      data: { question, evaluation },
    });
  } catch (error) {
    return next(error);
  }
}

async function completeSession(req, res, next) {
  try {
    const session = await InterviewSession.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Interview session not found.",
        errors: [],
      });
    }

    const evaluations = session.questions
      .filter((question) => question.evaluation)
      .map((question) => question.evaluation);

    if (!evaluations.length) {
      return res.status(400).json({
        success: false,
        message: "Submit and evaluate at least one answer before completing the session.",
        errors: [],
      });
    }

    session.performanceSummary = await generatePerformanceSummary({
      jobRole: session.jobRole,
      evaluations,
    });
    session.status = "Completed";
    await session.save();

    return res.status(200).json({
      success: true,
      message: "Interview session completed successfully.",
      data: { session },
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
    const [sessions, total] = await Promise.all([
      InterviewSession.find({ user: req.user._id }).sort({ createdAt: -1 }).skip(skip).limit(limit),
      InterviewSession.countDocuments({ user: req.user._id }),
    ]);
    return res.status(200).json({
      success: true,
      message: "Interview history retrieved successfully.",
      data: {
        sessions,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function getSession(req, res, next) {
  try {
    const session = await InterviewSession.findOne({ _id: req.params.id, user: req.user._id });
    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Interview session not found.",
        errors: [],
      });
    }
    return res.status(200).json({
      success: true,
      message: "Interview session retrieved successfully.",
      data: { session },
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteSession(req, res, next) {
  try {
    const deleted = await InterviewSession.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Interview session not found.",
        errors: [],
      });
    }
    return res.status(200).json({
      success: true,
      message: "Interview session deleted successfully.",
      data: { deletedId: deleted._id },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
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
};