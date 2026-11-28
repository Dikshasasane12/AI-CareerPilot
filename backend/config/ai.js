const {
  aiFallbackEnabled,
  aiProvider,
  geminiApiKey,
  geminiModel,
  groqApiKey,
  groqModel,
} = require("./env");

const providers = {
  gemini: {
    apiKey: geminiApiKey,
    endpoint: "https://generativelanguage.googleapis.com/v1beta/models",
    model: geminiModel,
  },
  groq: {
    apiKey: groqApiKey,
    endpoint: "https://api.groq.com/openai/v1/chat/completions",
    model: groqModel,
  },
};

function getProviderConfig(provider) {
  return providers[provider] || null;
}

function getAIStatus() {
  const primary = getProviderConfig(aiProvider);
  return {
    configured: Boolean(primary.apiKey),
    model: primary.model,
  };
}

module.exports = { aiFallbackEnabled, aiProvider, getAIStatus, getProviderConfig };