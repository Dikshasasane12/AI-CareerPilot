function normalizeSkillList(value) {
  if (!Array.isArray(value)) return [];

  const seen = new Set();
  return value
    .filter((skill) => typeof skill === "string")
    .map((skill) => skill.trim().replace(/\s+/g, " "))
    .filter((skill) => {
      if (!skill || skill.length > 60) return false;
      const key = skill.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 100);
}

function compareSkills(existingSkills, requiredSkills) {
  const existingNormalized = normalizeSkillList(existingSkills);
  const requiredNormalized = normalizeSkillList(requiredSkills);
  const existingKeys = new Set(existingNormalized.map((skill) => skill.toLowerCase()));

  const matchingSkills = requiredNormalized.filter((skill) =>
    existingKeys.has(skill.toLowerCase()),
  );
  const matchingKeys = new Set(matchingSkills.map((skill) => skill.toLowerCase()));
  const missingSkills = requiredNormalized.filter(
    (skill) => !matchingKeys.has(skill.toLowerCase()),
  );
  const matchPercentage = requiredNormalized.length
    ? Math.round((matchingSkills.length / requiredNormalized.length) * 100)
    : 0;

  return {
    existingSkills: existingNormalized,
    requiredSkills: requiredNormalized,
    matchingSkills,
    missingSkills,
    matchPercentage,
  };
}

function createLearningRoadmap(missingSkills) {
  return missingSkills.slice(0, 20).map((skill, index) => ({
    skill,
    title: `Build practical ${skill} experience`,
    description: `Learn the fundamentals, complete one small project using ${skill}, and be ready to explain a real example.`,
    completed: false,
  })).map((milestone, index) => ({ ...milestone, order: index + 1 }));
}

const { generateJson } = require("./aiService");
const { buildJsonPrompt } = require("../utils/prompts");

function normalizeSkills(value, limit = 100) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value
    .filter((skill) => typeof skill === "string")
    .map((skill) => skill.trim().replace(/\s+/g, " "))
    .filter((skill) => skill.length >= 1 && skill.length <= 60)
    .filter((skill) => {
      const key = skill.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit);
}

function calculateSkillGap(candidateSkills, requiredSkills) {
  const candidate = normalizeSkills(candidateSkills);
  const required = normalizeSkills(requiredSkills);
  const candidateSet = new Set(candidate.map((skill) => skill.toLowerCase()));
  const matching = required.filter((skill) => candidateSet.has(skill.toLowerCase()));
  const matchingSet = new Set(matching.map((skill) => skill.toLowerCase()));
  const missing = required.filter((skill) => !matchingSet.has(skill.toLowerCase()));
  const requiredSet = new Set(required.map((skill) => skill.toLowerCase()));
  const additional = candidate.filter((skill) => !requiredSet.has(skill.toLowerCase()));
  const matchPercentage = required.length
    ? Math.round((matching.length / required.length) * 100)
    : 0;

  return {
    candidateSkills: candidate,
    requiredSkills: required,
    matchingSkills: matching,
    missingSkills: missing,
    additionalSkills: additional,
    matchPercentage,
  };
}

function normalizeLearningRoadmap(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item && typeof item === "object")
    .slice(0, 30)
    .map((item) => ({
      topic: typeof item.topic === "string" ? item.topic.trim().slice(0, 100) : "",
      priority: ["High", "Medium", "Low"].includes(item.priority) ? item.priority : "Medium",
      estimatedDuration:
        typeof item.estimatedDuration === "string"
          ? item.estimatedDuration.trim().slice(0, 100)
          : "",
    }))
    .filter((item) => item.topic);
}

function validateStructuredSkillGap(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    const error = new Error("Gemini returned an invalid skill-gap analysis.");
    error.statusCode = 502;
    error.code = "SKILL_GAP_INVALID";
    throw error;
  }
  if (!Array.isArray(value.candidateSkills) || !Array.isArray(value.requiredSkills)) {
    const error = new Error("Gemini returned incomplete skill-gap fields.");
    error.statusCode = 502;
    error.code = "SKILL_GAP_INCOMPLETE";
    throw error;
  }
  return value;
}

async function analyzeResumeAndJob({ resumeText, jobDescription, jobTitle = "" }) {
  const prompt = buildJsonPrompt(
    [
      "Extract skills and create a skill-gap learning roadmap.",
      "Return exactly this JSON shape:",
      '{"candidateSkills":[],"requiredSkills":[],"learningRoadmap":[{"topic":"","priority":"High","estimatedDuration":""}]}',
      "candidateSkills: skills evidenced in the resume.",
      "requiredSkills: skills required by the job description.",
      "learningRoadmap: topics for missing skills only; priority must be High, Medium, or Low.",
      "Do not calculate percentages or include matchingSkills, missingSkills, or additionalSkills.",
      `Job title: ${jobTitle || "Not provided"}`,
    ].join("\n"),
    `RESUME:\n${resumeText}\n\nJOB DESCRIPTION:\n${jobDescription}`,
  );
  const generated = await generateJson(prompt, { temperature: 0.1, maxOutputTokens: 2500 });
  validateStructuredSkillGap(generated);
  const comparison = calculateSkillGap(generated.candidateSkills, generated.requiredSkills);
  return {
    ...comparison,
    learningRoadmap: normalizeLearningRoadmap(generated.learningRoadmap),
  };
}

module.exports = {
  analyzeResumeAndJob,
  calculateSkillGap,
  compareSkills,
  createLearningRoadmap,
  normalizeLearningRoadmap,
  normalizeSkillList,
  normalizeSkills,
  validateStructuredSkillGap,
};