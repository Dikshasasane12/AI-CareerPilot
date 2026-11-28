const { body, param } = require("express-validator");
const rateLimit = require("express-rate-limit");
const InterviewSession = require("../models/InterviewSession");
const {
  evaluateLiveInterviewAnswer,
  generateLiveFollowUpQuestion,
  generateLiveInterviewQuestion,
  generateLivePerformanceReport,
} = require("../services/interviewService");

const liveInterviewLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 45,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many live interview requests. Please try again later.",
    errors: [],
  },
});

const liveSessionIdRules = [param("id").isMongoId().withMessage("Invalid interview session ID.")];
const liveQuestionRules = [
  ...liveSessionIdRules,
  body("questionId").isMongoId().withMessage("Invalid interview question ID."),
];
const liveStartRules = [
  body("jobRole").trim().isLength({ min: 2, max: 150 }).withMessage("Job role must contain 2 to 150 characters."),
  body("interviewType").isIn(["Technical", "Behavioral", "Mixed"]).withMessage("Interview category is invalid."),
  body("difficulty").isIn(["Beginner", "Intermediate", "Advanced"]).withMessage("Difficulty is invalid."),
  body("durationMinutes")
    .custom((value) => [15, 30, 45, 60].includes(Number(value)))
    .withMessage("Duration must be 15, 30, 45, or 60 minutes."),
];
const liveAnswerRules = [
  ...liveQuestionRules,
  body("answer").trim().isLength({ min: 20, max: 10000 }).withMessage("Answer must contain 20 to 10000 characters."),
];

function respondError(res, status, message) {
  res.status(status).json({ success: false, message, errors: [] });
}

async function findOwnedLiveSession(req, res) {
  const session = await InterviewSession.findOne({
    _id: req.params.id,
    user: req.user._id,
  });
  if (!session) {
    respondError(res, 404, "Interview session not found.");
    return null;
  }
  if (session.mode !== "live") {
    respondError(res, 409, "This is not a live interview session.");
    return null;
  }
  return session;
}

function elapsedInterviewSeconds(session, now = Date.now()) {
  const startedAt = session.startedAt || session.createdAt;
  if (!startedAt) return 0;
  const pausedSeconds = Number(session.pausedDurationSeconds) || 0;
  const currentPauseSeconds =
    session.status === "Paused" && session.pausedAt
      ? Math.max(0, Math.floor((now - new Date(session.pausedAt).getTime()) / 1000))
      : 0;
  return Math.max(
    0,
    Math.floor((now - new Date(startedAt).getTime()) / 1000) - pausedSeconds - currentPauseSeconds,
  );
}

function maximumLiveQuestions(session) {
  return Math.min(15, Math.ceil(session.durationMinutes / 3));
}

async function startLiveSession(req, res, next) {
  try {
    const jobRole = req.body.jobRole.trim();
    const interviewType = req.body.interviewType;
    const question = await generateLiveInterviewQuestion({
      jobRole,
      interviewType,
      difficulty: req.body.difficulty,
    });
    const session = await InterviewSession.create({
      user: req.user._id,
      mode: "live",
      jobRole,
      experienceLevel: "Mid-level",
      interviewType,
      difficulty: req.body.difficulty,
      durationMinutes: Number(req.body.durationMinutes),
      startedAt: new Date(),
      pausedDurationSeconds: 0,
      questions: [question],
      status: "In Progress",
    });

    return res.status(201).json({
      success: true,
      message: "Live interview started.",
      data: { session },
    });
  } catch (error) {
    return next(error);
  }
}

async function submitLiveAnswer(req, res, next) {
  try {
    const session = await findOwnedLiveSession(req, res);
    if (!session) return;
    if (session.status !== "In Progress") {
      return respondError(res, 409, "Resume the live interview before submitting an answer.");
    }

    const question = session.questions.id(req.body.questionId);
    if (!question) return respondError(res, 404, "Interview question not found.");
    if (question.status !== "Pending" || question.evaluation) {
      return respondError(res, 409, "This question has already been answered or skipped.");
    }

    const answer = req.body.answer.trim();
    const evaluation = await evaluateLiveInterviewAnswer({
      jobRole: session.jobRole,
      interviewType: session.interviewType,
      difficulty: session.difficulty,
      question: question.question,
      answer,
      previousQuestions: session.questions.filter((item) => String(item._id) !== String(question._id)),
    });
    const updatedSession = await InterviewSession.findOneAndUpdate(
      {
        _id: session._id,
        user: req.user._id,
        mode: "live",
        status: "In Progress",
        questions: {
          $elemMatch: {
            _id: question._id,
            status: "Pending",
            evaluation: null,
          },
        },
      },
      {
        $set: {
          "questions.$.answer": answer,
          "questions.$.evaluation": evaluation,
          "questions.$.status": "Answered",
        },
        $inc: { __v: 1 },
      },
      { new: true, runValidators: true },
    );
    if (!updatedSession) {
      return respondError(res, 409, "This answer was already submitted or the session changed.");
    }

    const updatedQuestion = updatedSession.questions.id(req.body.questionId);
    return res.status(200).json({
      success: true,
      message: "Live interview answer evaluated.",
      data: { session: updatedSession, question: updatedQuestion, evaluation: updatedQuestion.evaluation },
    });
  } catch (error) {
    return next(error);
  }
}

async function generateNextLiveQuestion(req, res, next) {
  try {
    const session = await findOwnedLiveSession(req, res);
    if (!session) return;
    if (session.status !== "In Progress") {
      return respondError(res, 409, "Resume the live interview before requesting another question.");
    }

    const currentQuestion = session.questions.id(req.body.questionId);
    const lastQuestion = session.questions[session.questions.length - 1];
    if (!currentQuestion || String(lastQuestion?._id) !== String(currentQuestion._id)) {
      return respondError(res, 409, "Only the current interview question can be continued.");
    }
    if (!["Answered", "Skipped"].includes(currentQuestion.status)) {
      return respondError(res, 409, "Answer or skip the current question before continuing.");
    }
    if (elapsedInterviewSeconds(session) >= session.durationMinutes * 60) {
      return respondError(res, 409, "The interview time has ended. Complete the session to view your report.");
    }
    if (session.questions.length >= maximumLiveQuestions(session)) {
      return respondError(res, 409, "The question limit has been reached. Complete the session to view your report.");
    }

    const question = await generateLiveFollowUpQuestion({
      jobRole: session.jobRole,
      interviewType: session.interviewType,
      difficulty: session.difficulty,
      questions: session.questions,
    });
    const updatedSession = await InterviewSession.findOneAndUpdate(
      {
        _id: session._id,
        user: req.user._id,
        mode: "live",
        status: "In Progress",
        __v: session.__v,
        questions: {
          $elemMatch: {
            _id: currentQuestion._id,
            status: currentQuestion.status,
          },
        },
      },
      {
        $push: { questions: question },
        $inc: { __v: 1 },
      },
      { new: true, runValidators: true },
    );
    if (!updatedSession) {
      return respondError(res, 409, "The interview changed while the next question was being prepared.");
    }

    return res.status(200).json({
      success: true,
      message: "Follow-up question generated.",
      data: {
        session: updatedSession,
        question: updatedSession.questions[updatedSession.questions.length - 1],
        hasMoreQuestions: updatedSession.questions.length < maximumLiveQuestions(updatedSession),
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function skipLiveQuestion(req, res, next) {
  try {
    const session = await findOwnedLiveSession(req, res);
    if (!session) return;
    if (session.status !== "In Progress") {
      return respondError(res, 409, "Resume the live interview before skipping a question.");
    }
    const question = session.questions.id(req.body.questionId);
    const lastQuestion = session.questions[session.questions.length - 1];
    if (!question || String(lastQuestion?._id) !== String(question._id)) {
      return respondError(res, 409, "Only the current interview question can be skipped.");
    }
    if (question.status !== "Pending" || question.evaluation) {
      return respondError(res, 409, "This question has already been answered or skipped.");
    }

    const updatedSession = await InterviewSession.findOneAndUpdate(
      {
        _id: session._id,
        user: req.user._id,
        mode: "live",
        status: "In Progress",
        __v: session.__v,
        questions: { $elemMatch: { _id: question._id, status: "Pending", evaluation: null } },
      },
      {
        $set: { "questions.$.status": "Skipped" },
        $inc: { __v: 1 },
      },
      { new: true, runValidators: true },
    );
    if (!updatedSession) {
      return respondError(res, 409, "This question has already changed.");
    }
    return res.status(200).json({
      success: true,
      message: "Question skipped.",
      data: { session: updatedSession },
    });
  } catch (error) {
    return next(error);
  }
}

async function pauseLiveSession(req, res, next) {
  try {
    const session = await findOwnedLiveSession(req, res);
    if (!session) return;
    if (session.status !== "In Progress") {
      return respondError(res, 409, "Only an active live interview can be paused.");
    }
    const updatedSession = await InterviewSession.findOneAndUpdate(
      { _id: session._id, user: req.user._id, mode: "live", status: "In Progress", __v: session.__v },
      { $set: { status: "Paused", pausedAt: new Date() }, $inc: { __v: 1 } },
      { new: true, runValidators: true },
    );
    if (!updatedSession) return respondError(res, 409, "The interview changed before it could be paused.");
    return res.status(200).json({
      success: true,
      message: "Live interview paused.",
      data: { session: updatedSession },
    });
  } catch (error) {
    return next(error);
  }
}

async function resumeLiveSession(req, res, next) {
  try {
    const session = await findOwnedLiveSession(req, res);
    if (!session) return;
    if (session.status !== "Paused" || !session.pausedAt) {
      return respondError(res, 409, "This live interview is not paused.");
    }
    const pausedSeconds = Math.max(
      0,
      Math.floor((Date.now() - new Date(session.pausedAt).getTime()) / 1000),
    );
    const updatedSession = await InterviewSession.findOneAndUpdate(
      { _id: session._id, user: req.user._id, mode: "live", status: "Paused", __v: session.__v },
      {
        $set: { status: "In Progress", pausedAt: null },
        $inc: { pausedDurationSeconds: pausedSeconds, __v: 1 },
      },
      { new: true, runValidators: true },
    );
    if (!updatedSession) return respondError(res, 409, "The interview changed before it could be resumed.");
    return res.status(200).json({
      success: true,
      message: "Live interview resumed.",
      data: { session: updatedSession },
    });
  } catch (error) {
    return next(error);
  }
}

async function completeLiveSession(req, res, next) {
  try {
    const session = await findOwnedLiveSession(req, res);
    if (!session) return;
    if (!["In Progress", "Paused"].includes(session.status)) {
      return respondError(res, 409, "This live interview is already completed.");
    }
    const report = await generateLivePerformanceReport({
      jobRole: session.jobRole,
      interviewType: session.interviewType,
      difficulty: session.difficulty,
      questions: session.questions,
    });
    const completedAt = new Date();
    const updatedSession = await InterviewSession.findOneAndUpdate(
      {
        _id: session._id,
        user: req.user._id,
        mode: "live",
        status: { $in: ["In Progress", "Paused"] },
        __v: session.__v,
      },
      {
        $set: {
          status: "Completed",
          completedAt,
          elapsedSeconds: elapsedInterviewSeconds(session, completedAt.getTime()),
          performanceSummary: report.summary,
          performanceReport: report,
        },
        $inc: { __v: 1 },
      },
      { new: true, runValidators: true },
    );
    if (!updatedSession) {
      return respondError(res, 409, "The interview changed before the final report could be saved.");
    }
    return res.status(200).json({
      success: true,
      message: "Live interview completed.",
      data: { session: updatedSession, report: updatedSession.performanceReport },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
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
};
