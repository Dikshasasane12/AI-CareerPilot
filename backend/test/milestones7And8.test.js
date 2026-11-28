const assert = require("node:assert/strict");
const { test } = require("node:test");
const mongoose = require("mongoose");
const User = require("../models/User");
const SkillGapAnalysis = require("../models/SkillGapAnalysis");
const InterviewSession = require("../models/InterviewSession");
const {
  calculateSkillGap,
  normalizeLearningRoadmap,
  validateStructuredSkillGap,
} = require("../services/skillGapService");
const {
  normalizeEvaluation,
  normalizeQuestionList,
  buildPerformanceSummary,
} = require("../services/interviewService");
const { parseJsonText } = require("../services/aiService");
const { connectDB } = require("../config/db");
const { mongoUri } = require("../config/env");

test("skill-gap response validation rejects missing skill arrays", () => {
  assert.throws(
    () => validateStructuredSkillGap({ candidateSkills: [] }),
    (error) => error.code === "SKILL_GAP_INCOMPLETE",
  );
});

test("skill-gap match percentage is calculated only from matching required skills", () => {
  const result = calculateSkillGap(
    ["React", "JavaScript", "SQL"],
    ["React", "TypeScript", "Testing"],
  );
  assert.deepEqual(result.matchingSkills, ["React"]);
  assert.deepEqual(result.missingSkills, ["TypeScript", "Testing"]);
  assert.deepEqual(result.additionalSkills, ["JavaScript", "SQL"]);
  assert.equal(result.matchPercentage, 33);
});

test("learning roadmap normalizes priority and drops unnamed topics", () => {
  const result = normalizeLearningRoadmap([
    { topic: "TypeScript", priority: "High", estimatedDuration: "2 weeks" },
    { topic: "", priority: "High", estimatedDuration: "1 week" },
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].topic, "TypeScript");
  assert.equal(result[0].priority, "High");
});

test("interview questions require a non-empty valid question list", () => {
  assert.throws(
    () => normalizeQuestionList([], 5, "Technical"),
    (error) => error.code === "INTERVIEW_QUESTIONS_EMPTY",
  );
  const result = normalizeQuestionList(
    [{ question: "Explain closures.", category: "Technical" }],
    5,
    "Technical",
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].category, "Technical");
});

test("answer evaluation validates all score ranges and fields", () => {
  assert.throws(
    () =>
      normalizeEvaluation({
        relevance: 11,
        correctness: 8,
        clarity: 7,
        completeness: 6,
      }),
    (error) => error.code === "INTERVIEW_EVALUATION_INVALID",
  );

  const result = normalizeEvaluation({
    relevance: 8,
    correctness: 7,
    clarity: 9,
    completeness: 6,
    strengths: ["Clear structure"],
    improvements: ["Add an example"],
    suggestedAnswerPoints: ["Explain the result"],
  });
  assert.equal(result.relevance, 8);
  assert.deepEqual(result.strengths, ["Clear structure"]);
});

test("performance summary uses validated evaluations", () => {
  const result = buildPerformanceSummary([
    {
      relevance: 8,
      correctness: 8,
      clarity: 8,
      completeness: 8,
    },
  ]);
  assert.equal(result, "Average performance score: 8/10 across 1 evaluated answer(s).");
});

test("Gemini malformed output and empty output are provider errors", () => {
  assert.throws(
    () => parseJsonText("{bad json"),
    (error) => error.code === "AI_MALFORMED_RESPONSE",
  );
  assert.throws(
    () => parseJsonText(""),
    (error) => error.code === "AI_EMPTY_RESPONSE",
  );
});

test("skill-gap and interview records enforce authenticated user ownership", { skip: !mongoUri }, async () => {
  await connectDB(mongoUri);
  const users = await User.create([
    {
      fullName: "Milestone 78 Owner",
      email: `milestone78-owner-${Date.now()}@example.com`,
      password: "MilestonePass1",
    },
    {
      fullName: "Milestone 78 Other",
      email: `milestone78-other-${Date.now()}@example.com`,
      password: "MilestonePass1",
    },
  ]);

  let skillGap;
  let interview;
  try {
    skillGap = await SkillGapAnalysis.create({
      user: users[0]._id,
      resumeText: "I have React and JavaScript experience from several projects.",
      jobDescription: "We need React, TypeScript, and testing experience.",
      candidateSkills: ["React", "JavaScript"],
      requiredSkills: ["React", "TypeScript", "Testing"],
      matchingSkills: ["React"],
      missingSkills: ["TypeScript", "Testing"],
      additionalSkills: ["JavaScript"],
      matchPercentage: 33,
      learningRoadmap: [],
    });
    interview = await InterviewSession.create({
      user: users[0]._id,
      jobRole: "Frontend Engineer",
      experienceLevel: "Fresher",
      interviewType: "Mixed",
      questions: [
        { question: "Explain React state.", category: "Technical" },
      ],
    });

    assert.equal(await SkillGapAnalysis.countDocuments({ user: users[0]._id }), 1);
    assert.equal(await SkillGapAnalysis.countDocuments({ user: users[1]._id }), 0);
    assert.equal(await SkillGapAnalysis.findOne({ _id: skillGap._id, user: users[1]._id }), null);
    assert.equal(await InterviewSession.countDocuments({ user: users[0]._id }), 1);
    assert.equal(await InterviewSession.countDocuments({ user: users[1]._id }), 0);
    assert.equal(await InterviewSession.findOne({ _id: interview._id, user: users[1]._id }), null);
  } finally {
    await SkillGapAnalysis.deleteMany({ user: { $in: users.map((user) => user._id) } });
    await InterviewSession.deleteMany({ user: { $in: users.map((user) => user._id) } });
    await User.deleteMany({ _id: { $in: users.map((user) => user._id) } });
    await mongoose.disconnect();
  }
});
