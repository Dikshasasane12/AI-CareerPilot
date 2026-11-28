const assert = require("node:assert/strict");
const { test } = require("node:test");
const mongoose = require("mongoose");
const User = require("../models/User");
const SkillAnalysis = require("../models/SkillAnalysis");
const { compareSkills, createLearningRoadmap } = require("../services/skillGapService");
const { connectDB } = require("../config/db");
const { mongoUri } = require("../config/env");

test("skill match percentage is calculated from matching and required skills", () => {
  const result = compareSkills(
    ["JavaScript", " React ", "Git"],
    ["React", "TypeScript", "Testing", "React"],
  );

  assert.deepEqual(result.matchingSkills, ["React"]);
  assert.deepEqual(result.missingSkills, ["TypeScript", "Testing"]);
  assert.equal(result.matchPercentage, 33);
});

test("skill comparison returns zero percent when no required skills exist", () => {
  const result = compareSkills(["JavaScript"], []);
  assert.equal(result.matchPercentage, 0);
  assert.deepEqual(result.missingSkills, []);
});

test("learning roadmap is generated only for missing skills", () => {
  const roadmap = createLearningRoadmap(["TypeScript", "Testing"]);
  assert.equal(roadmap.length, 2);
  assert.equal(roadmap[0].skill, "TypeScript");
  assert.equal(roadmap[1].completed, false);
});

test("skill analysis enforces user ownership", { skip: !mongoUri }, async () => {
  await connectDB(mongoUri);
  const users = await User.create([
    {
      fullName: "Skill Owner",
      email: `skill-owner-${Date.now()}@example.com`,
      password: "SkillPass1",
    },
    {
      fullName: "Skill Other",
      email: `skill-other-${Date.now()}@example.com`,
      password: "SkillPass1",
    },
  ]);

  let analysis;
  try {
    const comparison = compareSkills(["React"], ["React", "TypeScript"]);
    analysis = await SkillAnalysis.create({
      user: users[0]._id,
      jobTitle: "Frontend Engineer",
      ...comparison,
      learningRoadmap: createLearningRoadmap(comparison.missingSkills),
    });

    assert.equal(await SkillAnalysis.countDocuments({ user: users[0]._id }), 1);
    assert.equal(await SkillAnalysis.countDocuments({ user: users[1]._id }), 0);
    assert.equal(
      await SkillAnalysis.findOne({ _id: analysis._id, user: users[1]._id }),
      null,
    );
  } finally {
    await SkillAnalysis.deleteMany({ user: { $in: users.map((user) => user._id) } });
    await User.deleteMany({ _id: { $in: users.map((user) => user._id) } });
    await mongoose.disconnect();
  }
});
