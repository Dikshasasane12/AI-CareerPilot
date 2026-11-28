const assert = require("node:assert/strict");
const { test } = require("node:test");
const mongoose = require("mongoose");
const User = require("../models/User");
const InterviewSession = require("../models/InterviewSession");
const { connectDB } = require("../config/db");
const { mongoUri } = require("../config/env");
const interviewServicePath = require.resolve("../services/interviewService");
const liveControllerPath = require.resolve("../controllers/liveInterviewController");

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function loadControllerWithServiceStubs(t, overrides = {}) {
  const service = require(interviewServicePath);
  const defaultStubs = {
    evaluateLiveInterviewAnswer: async () => ({
      relevance: 8,
      correctness: 7,
      clarity: 9,
      completeness: 8,
      answerStructure: 8,
      strengths: ["Clear reasoning"],
      improvements: ["Add a measurable result"],
      suggestedAnswerPoints: ["Explain the result"],
      suggestedAnswer: "Explain the context, action, and result.",
    }),
  };
  const stubs = { ...defaultStubs, ...overrides };
  const originals = Object.fromEntries(Object.keys(stubs).map((name) => [name, service[name]]));
  Object.assign(service, stubs);
  delete require.cache[liveControllerPath];
  const controller = require(liveControllerPath);
  t.after(() => {
    Object.assign(service, originals);
    delete require.cache[liveControllerPath];
  });
  return controller;
}

function liveEvaluation() {
  return {
    relevance: 8,
    correctness: 7,
    clarity: 9,
    completeness: 8,
    answerStructure: 8,
    strengths: ["Clear reasoning"],
    improvements: ["Add a measurable result"],
    suggestedAnswerPoints: ["Explain the result"],
    suggestedAnswer: "Explain the context, action, and result.",
  };
}

test("live interview schema supports additive session, question, and report data", async () => {
  const userId = new mongoose.Types.ObjectId();
  const session = new InterviewSession({
    user: userId,
    mode: "live",
    jobRole: "Frontend Engineer",
    experienceLevel: "Mid-level",
    interviewType: "Behavioral",
    difficulty: "Intermediate",
    durationMinutes: 30,
    startedAt: new Date(),
    pausedDurationSeconds: 0,
    status: "In Progress",
    questions: [{
      question: "Describe a challenging project.",
      category: "Behavioral",
      status: "Pending",
    }],
  });

  await session.validate();
  assert.equal(session.mode, "live");
  assert.equal(session.questions[0].status, "Pending");
  assert.equal(InterviewSession.schema.path("video"), undefined);
  assert.equal(
    InterviewSession.schema.path("questions").schema.path("evaluation").schema.path("answerStructure").instance,
    "Number",
  );
  assert.equal(InterviewSession.schema.path("performanceReport").schema.path("summary").instance, "String");

  const legacySession = new InterviewSession({
    user: userId,
    jobRole: "Designer",
    experienceLevel: "Fresher",
    interviewType: "Technical",
    questions: [{ question: "Explain a design system.", category: "Technical" }],
  });
  assert.equal(legacySession.mode, "practice");
  assert.equal(legacySession.difficulty, undefined);
});

test("live interview session and report persist in MongoDB under the session owner", { skip: !mongoUri }, async () => {
  await connectDB(mongoUri);
  let user;
  let sessionId;
  try {
    user = await User.create({
      fullName: "Live Interview Test Owner",
      email: `live-interview-${Date.now()}@example.test`,
      password: "LiveInterviewTest123",
    });
    const [session] = await InterviewSession.create([{
      user: user._id,
      mode: "live",
      jobRole: "Frontend Engineer",
      experienceLevel: "Mid-level",
      interviewType: "Behavioral",
      difficulty: "Intermediate",
      durationMinutes: 30,
      startedAt: new Date(Date.now() - 300000),
      pausedDurationSeconds: 0,
      elapsedSeconds: 300,
      completedAt: new Date(),
      status: "Completed",
      performanceSummary: "Clear and relevant answers.",
      questions: [{
        question: "Describe how you resolved a difficult project issue.",
        category: "Behavioral",
        answer: "I clarified the issue, worked through options, and documented the result.",
        status: "Answered",
        evaluation: liveEvaluation(),
      }],
      performanceReport: {
        overallScore: 8,
        technicalKnowledgeScore: 7,
        answerRelevanceScore: 8,
        communicationClarityScore: 9,
        answerStructureScore: 8,
        summary: "Clear and relevant answers.",
        strengths: ["Explains decisions clearly"],
        areasForImprovement: ["Quantify impact"],
        recommendedTopics: ["Project retrospectives"],
      },
    }]);
    sessionId = session._id;

    const stored = await InterviewSession.findOne({ _id: sessionId, user: user._id });
    const inaccessible = await InterviewSession.findOne({
      _id: sessionId,
      user: new mongoose.Types.ObjectId(),
    });
    assert.equal(stored.mode, "live");
    assert.equal(stored.difficulty, "Intermediate");
    assert.equal(stored.questions[0].evaluation.answerStructure, 8);
    assert.equal(stored.performanceReport.overallScore, 8);
    assert.equal(inaccessible, null);
  } finally {
    if (sessionId) await InterviewSession.deleteOne({ _id: sessionId });
    if (user) await User.deleteOne({ _id: user._id });
    await mongoose.disconnect();
  }
});

test("live answer submission uses owner scope and atomic duplicate protection", async (t) => {
  const controller = loadControllerWithServiceStubs(t, {
    evaluateLiveInterviewAnswer: async () => liveEvaluation(),
  });
  const originalFindOne = InterviewSession.findOne;
  const originalFindOneAndUpdate = InterviewSession.findOneAndUpdate;
  const userId = new mongoose.Types.ObjectId();
  const sessionId = new mongoose.Types.ObjectId();
  const questionId = new mongoose.Types.ObjectId();
  const question = {
    _id: questionId,
    question: "How do you make a UI change accessible?",
    answer: "",
    status: "Pending",
    evaluation: null,
  };
  const questions = [question];
  questions.id = (id) => questions.find((item) => String(item._id) === String(id));
  const session = {
    _id: sessionId,
    __v: 0,
    user: userId,
    mode: "live",
    jobRole: "Frontend Engineer",
    interviewType: "Technical",
    difficulty: "Intermediate",
    status: "In Progress",
    questions,
  };
  const answer = "I use semantic elements, keyboard navigation, and test with assistive technology.";
  let updateFilter;
  let updateOperation;
  let updateCount = 0;
  InterviewSession.findOne = async (filter) => {
    assert.equal(String(filter.user), String(userId));
    assert.equal(String(filter._id), String(sessionId));
    return session;
  };
  InterviewSession.findOneAndUpdate = async (filter, update, options) => {
    updateCount += 1;
    updateFilter = filter;
    updateOperation = update;
    assert.equal(options.runValidators, true);
    if (updateCount > 1) return null;
    question.answer = update.$set["questions.$.answer"];
    question.status = update.$set["questions.$.status"];
    question.evaluation = update.$set["questions.$.evaluation"];
    const updatedSession = { ...session, questions };
    updatedSession.questions.id = questions.id;
    return updatedSession;
  };

  const req = {
    params: { id: String(sessionId) },
    body: { questionId: String(questionId), answer },
    user: { _id: userId },
  };
  const firstResponse = responseRecorder();
  const secondResponse = responseRecorder();
  try {
    await controller.submitLiveAnswer(req, firstResponse, (error) => {
      throw error;
    });
    await controller.submitLiveAnswer(req, secondResponse, (error) => {
      throw error;
    });
  } finally {
    InterviewSession.findOne = originalFindOne;
    InterviewSession.findOneAndUpdate = originalFindOneAndUpdate;
  }

  assert.equal(firstResponse.statusCode, 200);
  assert.equal(firstResponse.body.data.question.answer, answer);
  assert.equal(firstResponse.body.data.question.status, "Answered");
  assert.ok(firstResponse.body.data.question.evaluation.answerStructure);
  assert.equal(updateFilter.user, userId);
  assert.equal(updateFilter.questions.$elemMatch.status, "Pending");
  assert.equal(updateOperation.$set["questions.$.answer"], answer);
  assert.equal(secondResponse.statusCode, 409);
  assert.match(secondResponse.body.message, /already been answered or skipped/i);
});

test("live interview start forwards database persistence failures", async (t) => {
  const controller = loadControllerWithServiceStubs(t, {
    generateLiveInterviewQuestion: async () => ({
      question: "How do you approach a complex technical problem?",
      category: "Technical",
      status: "Pending",
    }),
  });
  const originalCreate = InterviewSession.create;
  const databaseError = new Error("database write failed");
  InterviewSession.create = async (document) => {
    assert.equal(document.mode, "live");
    assert.equal(document.experienceLevel, "Mid-level");
    throw databaseError;
  };
  const response = responseRecorder();
  let nextError;
  try {
    await controller.startLiveSession(
      {
        body: {
          jobRole: "Frontend Engineer",
          interviewType: "Technical",
          difficulty: "Intermediate",
          durationMinutes: 30,
        },
        user: { _id: new mongoose.Types.ObjectId() },
      },
      response,
      (error) => { nextError = error; },
    );
  } finally {
    InterviewSession.create = originalCreate;
  }

  assert.equal(nextError, databaseError);
  assert.equal(response.body, null);
});

test("live completion persists the generated report under the authenticated owner", async (t) => {
  const report = {
    overallScore: 8,
    technicalKnowledgeScore: 7,
    answerRelevanceScore: 8,
    communicationClarityScore: 9,
    answerStructureScore: 8,
    summary: "Clear and relevant answers.",
    strengths: ["Structured explanation"],
    areasForImprovement: ["Quantify impact"],
    recommendedTopics: ["Accessibility testing"],
  };
  const controller = loadControllerWithServiceStubs(t, {
    generateLivePerformanceReport: async () => report,
  });
  const originalFindOne = InterviewSession.findOne;
  const originalFindOneAndUpdate = InterviewSession.findOneAndUpdate;
  const userId = new mongoose.Types.ObjectId();
  const sessionId = new mongoose.Types.ObjectId();
  const session = {
    _id: sessionId,
    __v: 0,
    user: userId,
    mode: "live",
    jobRole: "Frontend Engineer",
    interviewType: "Technical",
    difficulty: "Intermediate",
    durationMinutes: 30,
    startedAt: new Date(Date.now() - 60000),
    pausedDurationSeconds: 0,
    status: "In Progress",
    questions: [{ evaluation: liveEvaluation() }],
  };
  let updateFilter;
  let updateOperation;
  InterviewSession.findOne = async (filter) => {
    assert.equal(filter.user, userId);
    return session;
  };
  InterviewSession.findOneAndUpdate = async (filter, update) => {
    updateFilter = filter;
    updateOperation = update;
    return { ...session, status: "Completed", performanceReport: report };
  };
  const response = responseRecorder();
  try {
    await controller.completeLiveSession(
      { params: { id: String(sessionId) }, user: { _id: userId } },
      response,
      (error) => { throw error; },
    );
  } finally {
    InterviewSession.findOne = originalFindOne;
    InterviewSession.findOneAndUpdate = originalFindOneAndUpdate;
  }

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.data.report, report);
  assert.equal(updateFilter.user, userId);
  assert.equal(updateOperation.$set.status, "Completed");
  assert.equal(updateOperation.$set.performanceReport, report);
  assert.equal(updateOperation.$set.performanceSummary, report.summary);
});

test("live session lookup does not expose a session to a different owner", async (t) => {
  const controller = loadControllerWithServiceStubs(t);
  const originalFindOne = InterviewSession.findOne;
  const userId = new mongoose.Types.ObjectId();
  const sessionId = new mongoose.Types.ObjectId();
  let query;
  InterviewSession.findOne = async (filter) => {
    query = filter;
    return null;
  };
  const response = responseRecorder();
  try {
    await controller.generateNextLiveQuestion(
      { params: { id: String(sessionId) }, body: { questionId: String(new mongoose.Types.ObjectId()) }, user: { _id: userId } },
      response,
      (error) => {
        throw error;
      },
    );
  } finally {
    InterviewSession.findOne = originalFindOne;
  }

  assert.equal(String(query.user), String(userId));
  assert.equal(response.statusCode, 404);
  assert.equal(response.body.message, "Interview session not found.");
});
