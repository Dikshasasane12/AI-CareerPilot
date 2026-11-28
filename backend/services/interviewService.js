const { generateJson } = require("./aiService");
const { buildJsonPrompt } = require("../utils/prompts");
const { aiFallbackEnabled, aiProvider } = require("../config/ai");

const LIVE_MAX_SCORE = 10;

function createLiveAIError(message, statusCode = 502, code = "LIVE_AI_ERROR") {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  error.expose = true;
  return error;
}

async function generateLiveJson(prompt, options = {}) {
  if (aiProvider !== "groq" || aiFallbackEnabled) {
    throw createLiveAIError(
      "Live interviews require Groq with automatic provider fallback disabled.",
      503,
      "LIVE_AI_CONFIGURATION",
    );
  }

  try {
    return await generateJson(prompt, options);
  } catch (error) {
    if (error.code === "GROQ_NOT_CONFIGURED") {
      throw createLiveAIError(
        "Groq is not configured on this server. Configure GROQ_API_KEY to start live interviews.",
        503,
        "LIVE_AI_NOT_CONFIGURED",
      );
    }
    if (error.statusCode === 429) {
      throw createLiveAIError(
        "The AI interviewer is busy. Please wait a moment and try again.",
        429,
        "LIVE_AI_RATE_LIMITED",
      );
    }
    if (error.statusCode === 504) {
      throw createLiveAIError(
        "The AI interviewer timed out. Please try again.",
        504,
        "LIVE_AI_TIMEOUT",
      );
    }
    if (error.statusCode === 422) {
      throw createLiveAIError(
        "The AI interviewer could not process that input. Please revise the answer and try again.",
        422,
        "LIVE_AI_INPUT_REJECTED",
      );
    }
    if (["GROQ_AUTHENTICATION_FAILED", "GROQ_ACCESS_DENIED", "GROQ_MODEL_NOT_FOUND"].includes(error.code)) {
      throw createLiveAIError(
        "The live AI provider is not correctly configured on this server.",
        503,
        "LIVE_AI_CONFIGURATION",
      );
    }
    if (["AI_EMPTY_RESPONSE", "AI_MALFORMED_RESPONSE", "AI_OUTPUT_TRUNCATED"].includes(error.code)) {
      throw createLiveAIError(
        "The AI interviewer returned an incomplete or invalid response. Please try again.",
        502,
        "LIVE_AI_INVALID_RESPONSE",
      );
    }
    if (error.statusCode === 502) {
      throw createLiveAIError(
        "The AI interviewer returned an invalid or temporary upstream response. Please try again.",
        502,
        "LIVE_AI_UPSTREAM_ERROR",
      );
    }
    throw createLiveAIError(
      "The AI interviewer could not complete that request. Please try again.",
      503,
      "LIVE_AI_UNAVAILABLE",
    );
  }
}

function createProviderValidationError(message, code) {
  const error = new Error(message);
  error.statusCode = 502;
  error.code = code;
  return error;
}

function normalizeQuestionList(value, count, interviewType) {
  if (!Array.isArray(value)) {
    throw createProviderValidationError(
      "Gemini returned an invalid interview question list.",
      "INTERVIEW_QUESTIONS_INVALID",
    );
  }

  const questions = value
    .filter((item) => item && typeof item === "object")
    .slice(0, count)
    .map((item) => ({
      question: typeof item.question === "string" ? item.question.trim().slice(0, 1000) : "",
      category:
        item.category === "Technical" || item.category === "Behavioral"
          ? item.category
          : interviewType === "Behavioral"
            ? "Behavioral"
            : "Technical",
    }))
    .filter((item) => item.question);

  if (!questions.length) {
    throw createProviderValidationError(
      "Gemini returned no valid interview questions.",
      "INTERVIEW_QUESTIONS_EMPTY",
    );
  }
  return questions;
}

function validateScore(value, field) {
  if (!Number.isInteger(value) || value < 0 || value > 10) {
    throw createProviderValidationError(
      `Gemini returned an invalid ${field} score.`,
      "INTERVIEW_EVALUATION_INVALID",
    );
  }
  return value;
}

function normalizeStringArray(value, limit = 10, itemLimit = 500) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, limit)
    .map((item) => item.slice(0, itemLimit));
}

function normalizeEvaluation(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw createProviderValidationError(
      "Gemini returned an invalid answer evaluation.",
      "INTERVIEW_EVALUATION_INVALID",
    );
  }

  return {
    relevance: validateScore(value.relevance, "relevance"),
    correctness: validateScore(value.correctness, "correctness"),
    clarity: validateScore(value.clarity, "clarity"),
    completeness: validateScore(value.completeness, "completeness"),
    strengths: normalizeStringArray(value.strengths),
    improvements: normalizeStringArray(value.improvements),
    suggestedAnswerPoints: normalizeStringArray(value.suggestedAnswerPoints),
  };
}

async function generateInterviewQuestions({ jobRole, experienceLevel, interviewType, questionCount }) {
  const prompt = buildJsonPrompt(
    [
      "Generate role-specific interview questions.",
      "Return exactly this JSON shape:",
      '{"questions":[{"question":"","category":"Technical"}]}',
      `Job role: ${jobRole}`,
      `Experience level: ${experienceLevel}`,
      `Interview type: ${interviewType}`,
      `Question count: ${questionCount}`,
      "Category must be Technical or Behavioral.",
      "For Mixed, include both categories when possible.",
      "Do not include answers or numbering.",
    ].join("\n"),
    `${jobRole} interview preparation`,
  );
  const generated = await generateJson(prompt, { temperature: 0.3, maxOutputTokens: 3000 });
  if (!generated || typeof generated !== "object" || Array.isArray(generated)) {
    throw createProviderValidationError(
      "Gemini returned invalid interview session data.",
      "INTERVIEW_GENERATION_INVALID",
    );
  }
  return normalizeQuestionList(generated.questions, questionCount, interviewType);
}

async function evaluateInterviewAnswer({ jobRole, question, answer }) {
  const prompt = buildJsonPrompt(
    [
      "Evaluate the interview answer.",
      "Return exactly this JSON shape:",
      '{"relevance":0,"correctness":0,"clarity":0,"completeness":0,"strengths":[],"improvements":[],"suggestedAnswerPoints":[]}',
      "All four scores must be integers from 0 through 10.",
      "strengths: specific positive observations.",
      "improvements: specific actionable corrections.",
      "suggestedAnswerPoints: key points a stronger answer could include.",
      `Job role: ${jobRole}`,
      `Question: ${question}`,
    ].join("\n"),
    `Candidate answer:\n${answer}`,
  );
  const generated = await generateJson(prompt, { temperature: 0.1, maxOutputTokens: 1800 });
  return normalizeEvaluation(generated);
}

function buildPerformanceSummary(evaluations) {
  if (!evaluations.length) return "No evaluated answers were available.";
  const averages = evaluations.reduce(
    (total, evaluation) => ({
      relevance: total.relevance + evaluation.relevance,
      correctness: total.correctness + evaluation.correctness,
      clarity: total.clarity + evaluation.clarity,
      completeness: total.completeness + evaluation.completeness,
    }),
    { relevance: 0, correctness: 0, clarity: 0, completeness: 0 },
  );
  const score =
    (averages.relevance +
      averages.correctness +
      averages.clarity +
      averages.completeness) /
    (evaluations.length * 4);
  const rounded = Math.round(score * 10) / 10;
  return `Average performance score: ${rounded}/10 across ${evaluations.length} evaluated answer(s).`;
}

async function generatePerformanceSummary({ jobRole, evaluations }) {
  if (!evaluations.length) {
    return "No evaluated answers were available for this interview.";
  }
  const fallback = buildPerformanceSummary(evaluations);
  const prompt = buildJsonPrompt(
    [
      "Summarize overall interview performance.",
      "Return exactly this JSON shape:",
      '{"performanceSummary":""}',
      "Keep the summary concise, constructive, and specific.",
      `Job role: ${jobRole}`,
      `Deterministic score summary: ${fallback}`,
    ].join("\n"),
    JSON.stringify(evaluations),
  );
  const generated = await generateJson(prompt, { temperature: 0.2, maxOutputTokens: 800 });
  if (
    !generated ||
    typeof generated !== "object" ||
    Array.isArray(generated) ||
    typeof generated.performanceSummary !== "string" ||
    !generated.performanceSummary.trim()
  ) {
    return fallback;
  }
  return generated.performanceSummary.trim().slice(0, 3000);
}

function normalizeLiveQuestion(value, interviewType) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw createLiveAIError("The AI interviewer returned an invalid question.", 502, "LIVE_QUESTION_INVALID");
  }

  const question = typeof value.question === "string" ? value.question.trim().slice(0, 1000) : "";
  if (!question) {
    throw createLiveAIError("The AI interviewer returned an empty question.", 502, "LIVE_QUESTION_EMPTY");
  }
  if (!["Technical", "Behavioral", "HR"].includes(value.category)) {
    throw createLiveAIError(
      "The AI interviewer returned an invalid question category.",
      502,
      "LIVE_QUESTION_INVALID",
    );
  }

  const category =
    interviewType === "Mixed"
      ? value.category === "Behavioral" || value.category === "HR"
        ? "Behavioral"
        : "Technical"
      : interviewType;
  return { question, category, status: "Pending" };
}

function normalizeLiveEvaluation(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw createLiveAIError("The AI interviewer returned an invalid evaluation.", 502, "LIVE_EVALUATION_INVALID");
  }
  const scoreFields = ["relevance", "correctness", "clarity", "completeness", "answerStructure"];
  const scores = {};
  for (const field of scoreFields) {
    if (!Number.isInteger(value[field]) || value[field] < 0 || value[field] > LIVE_MAX_SCORE) {
      throw createLiveAIError(
        `The AI interviewer returned an invalid ${field} score.`,
        502,
        "LIVE_EVALUATION_INVALID",
      );
    }
    scores[field] = value[field];
  }

  const suggestedAnswer =
    typeof value.suggestedAnswer === "string" ? value.suggestedAnswer.trim().slice(0, 3000) : "";
  if (!suggestedAnswer) {
    throw createLiveAIError(
      "The AI interviewer returned no suggested answer.",
      502,
      "LIVE_EVALUATION_INVALID",
    );
  }

  return {
    ...scores,
    strengths: normalizeStringArray(value.strengths),
    improvements: normalizeStringArray(value.improvements),
    suggestedAnswerPoints: normalizeStringArray(value.suggestedAnswerPoints),
    suggestedAnswer,
  };
}

async function generateLiveInterviewQuestion({ jobRole, interviewType, difficulty }) {
  const prompt = buildJsonPrompt(
    [
      "Create the first question for a conversational job interview.",
      'Return exactly this JSON shape: {"question":"","category":"Technical"}',
      'The category must be "Technical" or "Behavioral".',
      "Ask one clear, role-relevant opening question and do not include an answer.",
      `Job role: ${jobRole}`,
      `Interview category: ${interviewType}`,
      `Difficulty: ${difficulty}`,
    ].join("\n"),
    "Generate the interview's opening question.",
  );
  const generated = await generateLiveJson(prompt, { temperature: 0.3, maxOutputTokens: 700 });
  return normalizeLiveQuestion(generated, interviewType);
}

function liveQuestionContext(questions) {
  return questions.map((item, index) => ({
    number: index + 1,
    category: item.category,
    question: String(item.question || "").slice(0, 1000),
    answer: String(item.answer || "").slice(0, 3000),
    status: item.status || (item.evaluation ? "Answered" : "Pending"),
    evaluation: item.evaluation
      ? {
          relevance: item.evaluation.relevance,
          correctness: item.evaluation.correctness,
          clarity: item.evaluation.clarity,
          completeness: item.evaluation.completeness,
          answerStructure: item.evaluation.answerStructure,
          strengths: normalizeStringArray(item.evaluation.strengths, 5, 250),
          improvements: normalizeStringArray(item.evaluation.improvements, 5, 250),
        }
      : null,
  }));
}

async function generateLiveFollowUpQuestion({
  jobRole,
  interviewType,
  difficulty,
  questions,
}) {
  const context = liveQuestionContext(questions);
  const latest = context[context.length - 1];
  if (!latest || !["Answered", "Skipped"].includes(latest.status)) {
    throw createLiveAIError(
      "Complete or skip the current question before requesting a follow-up.",
      409,
      "LIVE_FOLLOW_UP_NOT_READY",
    );
  }

  const prompt = buildJsonPrompt(
    [
      "Choose one adaptive next question for a conversational interview.",
      'Return exactly this JSON shape: {"question":"","category":"Technical"}',
      'The category must be "Technical" or "Behavioral".',
      "If the last question was answered, make the next question directly probe a specific claim, choice, or gap in that answer.",
      "Use the prior evaluation feedback to adapt the follow-up difficulty.",
      "If the last question was skipped, move to a new relevant topic without assuming an answer.",
      "Do not repeat or paraphrase any previous question. Do not provide an answer.",
      `Job role: ${jobRole}`,
      `Interview category: ${interviewType}`,
      `Target difficulty: ${difficulty}`,
      `Next question number: ${context.length + 1}`,
    ].join("\n"),
    JSON.stringify(context),
  );
  const generated = await generateLiveJson(prompt, { temperature: 0.35, maxOutputTokens: 700 });
  const nextQuestion = normalizeLiveQuestion(generated, interviewType);
  const normalized = nextQuestion.question.toLocaleLowerCase();
  if (context.some((item) => item.question.toLocaleLowerCase() === normalized)) {
    throw createLiveAIError(
      "The AI interviewer repeated a question. Please request another follow-up.",
      502,
      "LIVE_QUESTION_DUPLICATE",
    );
  }
  return nextQuestion;
}

async function evaluateLiveInterviewAnswer({
  jobRole,
  interviewType,
  difficulty,
  question,
  answer,
  previousQuestions,
}) {
  const prompt = buildJsonPrompt(
    [
      "Evaluate this answer using the transparent rubric below.",
      'Return exactly this JSON shape: {"relevance":0,"correctness":0,"clarity":0,"completeness":0,"answerStructure":0,"strengths":[],"improvements":[],"suggestedAnswerPoints":[],"suggestedAnswer":""}',
      "All five scores must be integers from 0 through 10.",
      "relevance: directly answers the question.",
      "correctness: role-appropriate technical or domain knowledge and reasoning.",
      "clarity: concise, understandable communication.",
      "completeness: covers the important parts without unsupported claims.",
      "answerStructure: logical organization, evidence, and outcome; do not infer confidence, personality, or traits from appearance or voice.",
      "Give specific strengths and actionable improvements.",
      "suggestedAnswerPoints must list key points. suggestedAnswer must be a concise example or outline; never invent candidate experience, and use placeholders for facts not provided.",
      `Job role: ${jobRole}`,
      `Interview category: ${interviewType}`,
      `Difficulty: ${difficulty}`,
      `Question: ${question}`,
      `Prior interview context: ${JSON.stringify(liveQuestionContext(previousQuestions || []))}`,
    ].join("\n"),
    `Candidate answer transcript:\n${answer}`,
  );
  const generated = await generateLiveJson(prompt, { temperature: 0.1, maxOutputTokens: 1800 });
  return normalizeLiveEvaluation(generated);
}

function averageEvaluationScore(evaluations, field) {
  if (!evaluations.length) return 0;
  const total = evaluations.reduce((sum, evaluation) => sum + evaluation[field], 0);
  return Math.round((total / evaluations.length) * 10) / 10;
}

async function generateLivePerformanceReport({ jobRole, interviewType, difficulty, questions }) {
  const evaluations = questions
    .map((item) => item.evaluation)
    .filter(
      (evaluation) =>
        evaluation &&
        ["relevance", "correctness", "clarity", "answerStructure"].every(
          (field) => Number.isInteger(evaluation[field]),
        ),
    );
  if (!evaluations.length) {
    return {
      overallScore: null,
      technicalKnowledgeScore: null,
      answerRelevanceScore: null,
      communicationClarityScore: null,
      answerStructureScore: null,
      summary: "No answers were evaluated, so a performance score is not available.",
      strengths: [],
      areasForImprovement: [],
      recommendedTopics: [],
    };
  }

  const scores = {
    technicalKnowledgeScore: averageEvaluationScore(evaluations, "correctness"),
    answerRelevanceScore: averageEvaluationScore(evaluations, "relevance"),
    communicationClarityScore: averageEvaluationScore(evaluations, "clarity"),
    answerStructureScore: averageEvaluationScore(evaluations, "answerStructure"),
  };
  const overallScore =
    Math.round(
      ((scores.technicalKnowledgeScore +
        scores.answerRelevanceScore +
        scores.communicationClarityScore +
        scores.answerStructureScore) /
        4) *
        10,
    ) / 10;
  const prompt = buildJsonPrompt(
    [
      "Write a concise final report for this interview.",
      'Return exactly this JSON shape: {"summary":"","strengths":[],"areasForImprovement":[],"recommendedTopics":[]}',
      "Base every observation on the supplied questions, answers, and validated evaluation feedback.",
      "Do not claim to measure facial expressions, confidence from appearance, personality, or other unsupported traits.",
      "Do not invent candidate experience or facts.",
      `Job role: ${jobRole}`,
      `Interview category: ${interviewType}`,
      `Difficulty: ${difficulty}`,
      `Rubric scores (0-10, averaged from question evaluations): ${JSON.stringify(scores)}`,
    ].join("\n"),
    JSON.stringify(liveQuestionContext(questions)),
  );
  const generated = await generateLiveJson(prompt, { temperature: 0.2, maxOutputTokens: 1200 });
  const summary =
    typeof generated?.summary === "string" ? generated.summary.trim().slice(0, 3000) : "";
  if (!summary) {
    throw createLiveAIError("The AI interviewer returned an invalid final report.", 502, "LIVE_REPORT_INVALID");
  }

  return {
    overallScore,
    ...scores,
    summary,
    strengths: normalizeStringArray(generated.strengths, 10, 500),
    areasForImprovement: normalizeStringArray(generated.areasForImprovement, 10, 500),
    recommendedTopics: normalizeStringArray(generated.recommendedTopics, 10, 250),
  };
}

module.exports = {
  buildPerformanceSummary,
  evaluateLiveInterviewAnswer,
  evaluateInterviewAnswer,
  generateLiveFollowUpQuestion,
  generateLiveInterviewQuestion,
  generateLivePerformanceReport,
  generateInterviewQuestions,
  generatePerformanceSummary,
  normalizeEvaluation,
  normalizeLiveEvaluation,
  normalizeLiveQuestion,
  normalizeQuestionList,
};