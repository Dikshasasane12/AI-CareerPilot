const dotenv = require("dotenv");

dotenv.config();

const portValue = process.env.PORT || "5000";
const port = Number(portValue);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

const nodeEnv = process.env.NODE_ENV || "development";
const mongoUri = process.env.MONGODB_URI?.trim() || "";
const jwtSecret = process.env.JWT_SECRET?.trim() || "";
const aiProvider = process.env.AI_PROVIDER?.trim().toLowerCase() || "groq";
const aiFallbackValue = process.env.AI_FALLBACK_ENABLED?.trim().toLowerCase() || "false";
if (!["true", "false"].includes(aiFallbackValue)) {
  throw new Error("AI_FALLBACK_ENABLED must be true or false.");
}
const aiFallbackEnabled = aiFallbackValue === "true";
const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || "";
const geminiModel = process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash";
const groqApiKey = process.env.GROQ_API_KEY?.trim() || "";
const groqModel = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";
const clientUrl =
  process.env.CLIENT_URL?.trim() ||
  (nodeEnv === "production" ? "" : "http://localhost:5173");

if (mongoUri && !/^mongodb(?:\+srv)?:\/\//i.test(mongoUri)) {
  throw new Error("MONGODB_URI must use the mongodb:// or mongodb+srv:// scheme.");
}

if (!["gemini", "groq"].includes(aiProvider)) {
  throw new Error("AI_PROVIDER must be either gemini or groq.");
}

if (nodeEnv === "production" && !mongoUri) {
  throw new Error("MONGODB_URI is required in production.");
}

if (nodeEnv === "production" && !jwtSecret) {
  throw new Error("JWT_SECRET is required in production.");
}

if (nodeEnv === "production" && !clientUrl) {
  throw new Error("CLIENT_URL is required in production.");
}

module.exports = {
  aiFallbackEnabled,
  aiProvider,
  clientUrl,
  geminiApiKey,
  geminiModel,
  groqApiKey,
  groqModel,
  jwtSecret,
  mongoUri,
  nodeEnv,
  port,
};
