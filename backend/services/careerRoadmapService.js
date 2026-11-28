const { generateJson } = require("./aiService");
const { buildJsonPrompt } = require("../utils/prompts");

function normalizeStringArray(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((item) => String(item || "").trim()).filter(Boolean))].slice(0, 100);
}

function buildRoadmapPrompt(input, revision = false) {
  const instruction = revision
    ? "Create a revised career roadmap for the user's changed target or progress. Preserve useful completed work and clearly reorganize remaining learning."
    : "Create a personalized career roadmap.";

  return buildJsonPrompt(
    `${instruction} Return exactly this JSON shape: {
      "currentAssessment": "string",
      "skillsRequired": ["string"],
      "phases": [{"title":"string","description":"string","estimatedTime":"string","topics":["string"],"technologies":["string"],"exercises":["string"],"miniProjects":["string"],"completionCriteria":["string"],"completed":false}],
      "weeklyTasks": [{"weekNumber":1,"topics":["string"],"objectives":["string"],"assignments":["string"],"projectTasks":["string"],"expectedOutcomes":["string"],"completed":false}],
      "majorProjects": ["string"],
      "interviewPreparation": ["string"],
      "learningResources": [{"title":"string","url":"string or empty","type":"string","description":"string"}]
    }. Use only verified, official or reputable resource URLs. Never invent links. If unsure, use an empty url.`,
    JSON.stringify(input),
  );
}

function validateRoadmapShape(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw Object.assign(new Error("The AI provider returned an unexpected roadmap shape."), {
      statusCode: 502,
      code: "AI_RESPONSE_VALIDATION_FAILED",
    });
  }
  return {
    currentAssessment: String(data.currentAssessment || "").slice(0, 5000),
    skillsRequired: normalizeStringArray(data.skillsRequired),
    phases: Array.isArray(data.phases) ? data.phases.slice(0, 24).map((phase, index) => ({
      title: String(phase?.title || `Learning phase ${index + 1}`).slice(0, 150),
      description: String(phase?.description || "").slice(0, 3000),
      estimatedTime: String(phase?.estimatedTime || "").slice(0, 100),
      topics: normalizeStringArray(phase?.topics),
      technologies: normalizeStringArray(phase?.technologies),
      exercises: normalizeStringArray(phase?.exercises),
      miniProjects: normalizeStringArray(phase?.miniProjects),
      completionCriteria: normalizeStringArray(phase?.completionCriteria),
      completed: Boolean(phase?.completed),
    })) : [],
    weeklyTasks: Array.isArray(data.weeklyTasks) ? data.weeklyTasks.slice(0, 52).map((task, index) => ({
      weekNumber: Number.isInteger(task?.weekNumber) && task.weekNumber > 0 ? task.weekNumber : index + 1,
      topics: normalizeStringArray(task?.topics),
      objectives: normalizeStringArray(task?.objectives),
      assignments: normalizeStringArray(task?.assignments),
      projectTasks: normalizeStringArray(task?.projectTasks),
      expectedOutcomes: normalizeStringArray(task?.expectedOutcomes),
      completed: Boolean(task?.completed),
    })) : [],
    majorProjects: normalizeStringArray(data.majorProjects),
    interviewPreparation: normalizeStringArray(data.interviewPreparation),
    learningResources: Array.isArray(data.learningResources) ? data.learningResources.slice(0, 30).map((resource) => ({
      title: String(resource?.title || "").slice(0, 200),
      url: String(resource?.url || "").slice(0, 500),
      type: String(resource?.type || "Learning resource").slice(0, 100),
      description: String(resource?.description || "").slice(0, 1000),
    })).filter((resource) => resource.title) : [],
  };
}

async function generateRoadmap(input, revision = false) {
  if (!input?.targetRole) {
    throw Object.assign(new Error("A target job role is required."), { statusCode: 400, code: "VALIDATION_ERROR" });
  }
  const data = await generateJson(buildRoadmapPrompt(input, revision), {
    timeoutMs: 30000,
    maxOutputTokens: 8000,
  });
  return validateRoadmapShape(data);
}

module.exports = { generateRoadmap, normalizeStringArray, validateRoadmapShape };
