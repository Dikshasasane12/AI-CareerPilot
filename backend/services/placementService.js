const { generateJson } = require("./aiService");
const { buildJsonPrompt } = require("../utils/prompts");

const CATEGORY_WEIGHTS = Object.freeze({
  "Technical skills": 25,
  "Practical project experience": 20,
  "Problem-solving knowledge": 15,
  "Resume and role alignment": 15,
  "Interview preparation": 15,
  "Communication preparation": 10,
});

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function normalizeItems(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((item) => String(item || "").trim()).filter(Boolean))];
}

function evidenceStatus(evidenceCount, totalPossible) {
  if (!evidenceCount) return "missing";
  if (evidenceCount < totalPossible) return "partial";
  return "provided";
}

function readinessLevel(score) {
  if (score >= 80) return "Strong Preparation";
  if (score >= 65) return "Nearly Ready";
  if (score >= 40) return "Developing";
  return "Needs Preparation";
}

function calculatePlacementReadiness(input = {}) {
  const skills = normalizeItems(input.currentSkills);
  const projects = normalizeItems(input.projects);
  const problemAreas = normalizeItems(input.problemSolvingEvidence);
  const resumeText = String(input.resumeText || "").trim();
  const interviewPractice = normalizeItems(input.interviewPractice);
  const communicationEvidence = normalizeItems(input.communicationEvidence);

  const rawCategories = [
    {
      name: "Technical skills",
      score: skills.length ? clamp(skills.length * 10 + (input.knowledgeLevel ? 15 : 0)) : 0,
      evidenceStatus: evidenceStatus(skills.length, 6),
      explanation: skills.length ? `${skills.length} technical skill areas provided.` : "No technical skills were provided.",
    },
    {
      name: "Practical project experience",
      score: projects.length ? clamp(projects.length * 18 + 10) : 0,
      evidenceStatus: evidenceStatus(projects.length, 4),
      explanation: projects.length ? `${projects.length} project(s) provided as evidence.` : "No project evidence was provided.",
    },
    {
      name: "Problem-solving knowledge",
      score: problemAreas.length ? clamp(problemAreas.length * 20) : 0,
      evidenceStatus: evidenceStatus(problemAreas.length, 4),
      explanation: problemAreas.length ? `${problemAreas.length} problem-solving evidence areas provided.` : "No problem-solving evidence was provided.",
    },
    {
      name: "Resume and role alignment",
      score: resumeText ? clamp(Math.round(resumeText.length / 25) + (input.roleAlignmentEvidence ? 20 : 0)) : 0,
      evidenceStatus: resumeText ? "partial" : "missing",
      explanation: resumeText ? "Resume information is available for review." : "No resume or role-alignment evidence was provided.",
    },
    {
      name: "Interview preparation",
      score: interviewPractice.length ? clamp(interviewPractice.length * 25) : 0,
      evidenceStatus: evidenceStatus(interviewPractice.length, 3),
      explanation: interviewPractice.length ? `${interviewPractice.length} interview preparation evidence items provided.` : "No interview practice evidence was provided.",
    },
    {
      name: "Communication preparation",
      score: communicationEvidence.length ? clamp(communicationEvidence.length * 30) : 0,
      evidenceStatus: evidenceStatus(communicationEvidence.length, 3),
      explanation: communicationEvidence.length ? `${communicationEvidence.length} communication evidence items provided.` : "Communication evidence is not available or relevant.",
    },
  ];

  const categories = rawCategories.map((category) => ({
    ...category,
    score: clamp(category.score),
    weight: CATEGORY_WEIGHTS[category.name],
    contribution: Math.round(category.score * CATEGORY_WEIGHTS[category.name] / 100),
  }));

  const overallScore = clamp(categories.reduce((sum, category) => sum + category.contribution, 0));
  const strongAreas = categories.filter((category) => category.score >= 65).map((category) => category.name);
  const improvementAreas = categories.filter((category) => category.score < 65).map((category) => category.name);
  const missingEvidence = categories.filter((category) => category.evidenceStatus === "missing").map((category) => category.name);

  const nextActions = improvementAreas.slice(0, 5).map((area) => {
    if (area === "Technical skills") return "Complete focused learning and practice for the target role's core skills.";
    if (area === "Practical project experience") return "Build and document one role-aligned portfolio project.";
    if (area === "Problem-solving knowledge") return "Practice algorithmic and domain problem-solving tasks consistently.";
    if (area === "Resume and role alignment") return "Tailor your resume to the selected role using verified skills and projects.";
    if (area === "Interview preparation") return "Complete mock interviews and rehearse role-specific questions.";
    return "Prepare a concise project and work-experience walkthrough.";
  });

  return { overallScore, readinessLevel: readinessLevel(overallScore), categories, strongAreas, improvementAreas, missingEvidence, nextActions };
}

async function explainPlacementAssessment(input, result) {
  const prompt = buildJsonPrompt(
    'Explain the assessment without changing the numerical score or readiness category. Return {"explanation":"string","nextActions":["string"],"recommendedProjects":["string"]}.',
    JSON.stringify({ input, result }),
  );
  const data = await generateJson(prompt, { timeoutMs: 30000, maxOutputTokens: 3000 });
  return {
    explanation: String(data?.explanation || "").slice(0, 5000),
    nextActions: Array.isArray(data?.nextActions) ? data.nextActions.slice(0, 10).map(String) : result.nextActions,
  };
}

module.exports = {
  CATEGORY_WEIGHTS,
  calculatePlacementReadiness,
  explainPlacementAssessment,
  readinessLevel,
};
