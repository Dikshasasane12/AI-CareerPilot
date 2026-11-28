const rateLimit = require("express-rate-limit");
const { getAIStatus } = require("../config/ai");
const { generateJson } = require("../services/aiService");
const { buildJsonPrompt } = require("../utils/prompts");

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many AI requests. Try again later.",
    errors: [],
  },
});

async function testConnection(req, res, next) {
  try {
    const prompt = buildJsonPrompt(
      "Return this exact shape: {\"provider\":\"gemini\",\"ok\":true}. Do not add other fields.",
      "AI CareerPilot connection test",
    );
    const data = await generateJson(prompt, { timeoutMs: 30000 });
    if (!data || data.provider !== "gemini" || data.ok !== true) {
      const error = new Error("Gemini returned a response with an unexpected shape.");
      error.statusCode = 502;
      error.code = "AI_RESPONSE_VALIDATION_FAILED";
      throw error;
    }

    return res.status(200).json({
      success: true,
      message: "Gemini connection verified.",
      data: { status: getAIStatus(), response: data },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { aiLimiter, testConnection };
