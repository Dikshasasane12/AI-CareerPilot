const assert = require("node:assert/strict");
const { test } = require("node:test");
const mongoose = require("mongoose");
const User = require("../models/User");
const JobApplication = require("../models/JobApplication");
const InterviewSession = require("../models/InterviewSession");
const SkillGapAnalysis = require("../models/SkillGapAnalysis");
const { connectDB } = require("../config/db");
const { mongoUri } = require("../config/env");

test("job application ownership prevents cross-user access", { skip: !mongoUri }, async () => {
  await connectDB(mongoUri);
  const users = await User.create([
    { fullName: "Application Owner", email: `application-owner-${Date.now()}@example.com`, password: "Application1" },
    { fullName: "Application Other", email: `application-other-${Date.now()}@example.com`, password: "Application1" },
  ]);

  let application;
  try {
    application = await JobApplication.create({
      user: users[0]._id,
      companyName: "Northstar Labs",
      jobTitle: "Frontend Engineer",
      applicationDate: new Date("2026-11-20"),
      status: "Interview",
      interviewDate: new Date("2026-11-27"),
    });

    assert.equal(await JobApplication.countDocuments({ user: users[0]._id }), 1);
    assert.equal(await JobApplication.countDocuments({ user: users[1]._id }), 0);
    assert.equal(
      await JobApplication.findOne({ _id: application._id, user: users[1]._id }),
      null,
    );
  } finally {
    await JobApplication.deleteMany({ user: { $in: users.map((user) => user._id) } });
    await User.deleteMany({ _id: { $in: users.map((user) => user._id) } });
    await mongoose.disconnect();
  }
});

test("dashboard aggregation calculates status and empty metrics from real collections", { skip: !mongoUri }, async () => {
  await connectDB(mongoUri);
  const user = await User.create({
    fullName: "Dashboard Test",
    email: `dashboard-test-${Date.now()}@example.com`,
    password: "DashboardPass1",
  });

  try {
    await JobApplication.create([
      { user: user._id, companyName: "One", jobTitle: "Engineer", applicationDate: new Date("2026-11-10"), status: "Applied" },
      { user: user._id, companyName: "Two", jobTitle: "Engineer", applicationDate: new Date("2026-11-12"), status: "Interview", interviewDate: new Date("2026-12-10") },
      { user: user._id, companyName: "Three", jobTitle: "Engineer", applicationDate: new Date("2026-11-14"), status: "Offer" },
    ]);

    const [total, inProgress, interviews, offers, rejected] = await Promise.all([
      JobApplication.countDocuments({ user: user._id }),
      JobApplication.countDocuments({ user: user._id, status: { $in: ["Applied", "Screening", "Interview"] } }),
      JobApplication.countDocuments({ user: user._id, status: "Interview", interviewDate: { $gte: new Date() } }),
      JobApplication.countDocuments({ user: user._id, status: "Offer" }),
      JobApplication.countDocuments({ user: user._id, status: "Rejected" }),
    ]);

    assert.equal(total, 3);
    assert.equal(inProgress, 2);
    assert.equal(interviews, 1);
    assert.equal(offers, 1);
    assert.equal(rejected, 0);
  } finally {
    await JobApplication.deleteMany({ user: user._id });
    await InterviewSession.deleteMany({ user: user._id });
    await SkillGapAnalysis.deleteMany({ user: user._id });
    await User.deleteOne({ _id: user._id });
    await mongoose.disconnect();
  }
});
