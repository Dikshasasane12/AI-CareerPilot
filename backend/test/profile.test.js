const assert = require("node:assert/strict");
const { test } = require("node:test");
const mongoose = require("mongoose");
const User = require("../models/User");
const { connectDB } = require("../config/db");
const { mongoUri } = require("../config/env");

test("profile model hashes passwords and never serializes password hashes", { skip: !mongoUri }, async () => {
  await connectDB(mongoUri);

  const email = `profile-test-${Date.now()}@example.com`;
  const user = await User.create({
    fullName: "Profile Test",
    email,
    password: "CurrentPass1",
    skills: ["JavaScript"],
  });

  try {
    const stored = await User.findById(user._id).select("+password");
    assert.equal(await stored.comparePassword("CurrentPass1"), true);
    assert.notEqual(stored.password, "CurrentPass1");
    assert.equal(JSON.parse(JSON.stringify(stored)).password, undefined);

    stored.password = "UpdatedPass2";
    await stored.save();
    assert.equal(await stored.comparePassword("UpdatedPass2"), true);
  } finally {
    await User.deleteOne({ _id: user._id });
  }

  await mongoose.disconnect();
});
