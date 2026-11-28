const { generateJson } = require("./aiService");
const { buildJsonPrompt } = require("../utils/prompts");

function normalizeStringArray(value, limit = 30, itemLimit = 150) {
  if (!Array.isArray(value)) return [];
  const normalized = value
    .filter((item) => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, limit)
    .map((item) => item.slice(0, itemLimit));
  return [...new Set(normalized)];
}

function normalizeAnalysis(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    const error = new Error("Gemini returned an invalid job analysis object.");
    error.statusCode = 502;
    error.code = "JOB_ANALYSIS_INVALID";
    throw error;
  }

  const requiredSkills = normalizeStringArray(value.requiredSkills);
  const responsibilities = normalizeStringArray(value.responsibilities, 30, 500);
  const importantKeywords = normalizeStringArray(value.importantKeywords);
  const summary = typeof value.summary === "string" ? value.summary.trim().slice(0, 5000) : "";
  const experienceRequirements =
    typeof value.experienceRequirements === "string"
      ? value.experienceRequirements.trim().slice(0, 3000)
      : "";

  if (!requiredSkills.length && !responsibilities.length && !summary) {
    const error = new Error("Gemini returned an incomplete job analysis.");
    error.statusCode = 502;
    error.code = "JOB_ANALYSIS_INCOMPLETE";
    throw error;
  }

  return { requiredSkills, responsibilities, experienceRequirements, summary, importantKeywords };
}

async function analyzeJobDescription({ jobTitle, companyName, jobDescription }) {
  const prompt = buildJsonPrompt(
    [
      "Analyze the job description and return a JSON object with exactly these fields:",
      "- requiredSkills: string array",
      "- responsibilities: string array",
      "- experienceRequirements: string",
      "- summary: string",
      "- importantKeywords: string array",
      `Job title: ${jobTitle}`,
      `Company: ${companyName || "Not provided"}`,
      "Do not invent information that is not supported by the description.",
    ].join("\n"),
    jobDescription,
  );

  const generated = await generateJson(prompt, {
    temperature: 0.1,
    maxOutputTokens: 2048,
  });
  return normalizeAnalysis(generated);
}

module.exports = { analyzeJobDescription, normalizeAnalysis };