const assert = require("node:assert/strict");
const { test } = require("node:test");
const { calculatePlacementReadiness } = require("../services/placementService");
const { recommendCareers, findCareer } = require("../services/careerDiscoveryService");
const { validateRoadmapShape } = require("../services/careerRoadmapService");

test("placement readiness distinguishes missing evidence from low performance", () => {
  const result = calculatePlacementReadiness({ currentSkills: ["JavaScript"] });
  assert.equal(result.overallScore < 50, true);
  assert.equal(result.readinessLevel, "Needs Preparation");
  assert.ok(result.missingEvidence.includes("Resume and role alignment"));
});

test("placement readiness category scores use weighted contributions", () => {
  const result = calculatePlacementReadiness({
    currentSkills: ["JavaScript", "React", "Node.js", "MongoDB", "Git", "Testing"],
    projects: ["Portfolio", "API", "Dashboard", "Mobile app"],
    problemSolvingEvidence: ["LeetCode", "Debugging", "System design"],
    resumeText: "Experienced in React and Node.js with documented projects.",
    interviewPractice: ["Mock interview", "Behavioral", "Technical"],
    communicationEvidence: ["Presentation", "Project walkthrough"],
  });
  assert.ok(result.overallScore > 0);
  assert.equal(result.categories.reduce((sum, category) => sum + category.contribution, 0), result.overallScore);
});

test("career recommendations are ranked by deterministic matching", () => {
  const recommendations = recommendCareers({
    currentSkills: ["JavaScript", "React", "Node.js", "MongoDB", "Git"],
    preferredTechnologies: ["React"],
  });
  assert.equal(recommendations[0].title, "MERN Stack Developer");
  assert.ok(recommendations[0].matchScore >= recommendations[1].matchScore);
  assert.ok(Array.isArray(recommendations[0].matchedSkills));
  assert.ok(Array.isArray(recommendations[0].missingSkills));
});

test("career database lookup accepts title or slug", () => {
  assert.equal(findCareer("mern-stack-developer").title, "MERN Stack Developer");
  assert.equal(findCareer("Data Scientist").slug, "data-scientist");
});

test("roadmap shape validation normalizes incomplete AI arrays", () => {
  const result = validateRoadmapShape({
    currentAssessment: "Beginner",
    skillsRequired: ["Git", "Git", ""],
    phases: [{ title: "Foundation", topics: ["JavaScript"], completionCriteria: ["Complete exercise"] }],
    weeklyTasks: [{ weekNumber: 1, topics: ["JavaScript"], completed: false }],
  });
  assert.deepEqual(result.skillsRequired, ["Git"]);
  assert.equal(result.phases[0].title, "Foundation");
  assert.equal(result.weeklyTasks[0].weekNumber, 1);
});
