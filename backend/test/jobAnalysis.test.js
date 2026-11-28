const assert = require("node:assert/strict");
const { test } = require("node:test");
const mongoose = require("mongoose");
const User = require("../models/User");
const JobAnalysis = require("../models/JobAnalysis");
const { normalizeAnalysis } = require("../services/jobAnalyzerService");
const { connectDB } = require("../config/db");
const { mongoUri } = require("../config/env");

test("job analysis normalizes and de-duplicates provider arrays", () => {
  const result = normalizeAnalysis({
    requiredSkills: [" React ", "JavaScript", "React", "", 42],
    responsibilities: ["Build interfaces"],
    experienceRequirements: " 2 years of experience ",
    summary: " Frontend role ",
    importantKeywords: [" React ", "UI"],
  });

  assert.deepEqual(result.requiredSkills, ["React", "JavaScript"]);
  assert.deepEqual(result.responsibilities, ["Build interfaces"]);
  assert.equal(result.experienceRequirements, "2 years of experience");
  assert.equal(result.summary, "Frontend role");
  assert.deepEqual(result.importantKeywords, ["React", "UI"]);
});

test("job analysis rejects incomplete provider objects", () => {
  assert.throws(
    () => normalizeAnalysis({ requiredSkills: [], responsibilities: [], summary: "" }),
    (error) => error.code === "JOB_ANALYSIS_INCOMPLETE",
  );
});

test("job analysis model isolates records by Mongo user ownership", { skip: !mongoUri }, async () => {
  await connectDB(mongoUri);
  const users = await User.create([
    {
      fullName: "Analysis Owner",
      email: `analysis-owner-${Date.now()}@example.com`,
      password: "AnalysisPass1",
    },
    {
      fullName: "Analysis Other",
      email: `analysis-other-${Date.now()}@example.com`,
      password: "AnalysisPass1",
    },
  ]);

  let saved;
  try {
    saved = await JobAnalysis.create({
      user: users[0]._id,
      jobTitle: "Frontend Engineer",
      companyName: "Northstar Labs",
      jobDescription: "Build React interfaces and collaborate with product and design teams.",
      requiredSkills: ["React"],
      responsibilities: ["Build React interfaces"],
      experienceRequirements: "One or more projects",
      summary: "Frontend role",
      importantKeywords: ["React", "UI"],
    });

    const ownerRecords = await JobAnalysis.find({ user: users[0]._id });
    const otherRecords = await JobAnalysis.find({ user: users[1]._id });
    const crossOwnerLookup = await JobAnalysis.findOne({ _id: saved._id, user: users[1]._id });

    assert.equal(ownerRecords.length, 1);
    assert.equal(otherRecords.length, 0);
    assert.equal(crossOwnerLookup, null);
  } finally {
    await JobAnalysis.deleteMany({ _id: saved ? saved._id : { $exists: true }, user: { $in: users.map((user) => user._id) } });
    await User.deleteMany({ _id: { $in: users.map((user) => user._id) } });
    await mongoose.disconnect();
  }
});
