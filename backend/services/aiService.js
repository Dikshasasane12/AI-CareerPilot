const {
  aiFallbackEnabled,
  aiProvider,
  getProviderConfig,
} = require("../config/ai");

const MAX_RETRIES = 2;
const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);
const PROVIDER_LABELS = { gemini: "Gemini", groq: "Groq" };
const PROVIDER_KEY_NAMES = { gemini: "GEMINI_API_KEY", groq: "GROQ_API_KEY" };

function createAIError(message, statusCode, code, options = {}) {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  error.expose = true;
  error.retryable = options.retryable === true;
  error.fallbackEligible = options.fallbackEligible === true;
  return error;
}

function redactProviderMessage(message) {
  return String(message || "")
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, "[REDACTED_MONGODB_URI]")
    .replace(/\bBearer\s+[^\s"'<>]+/gi, "Bearer [REDACTED]")
    .replace(/\b(?:authorization|password|passwd|pwd|secret|token|api[_-]?key|key)(\s*[:=]\s*)["']?[^\s,;"']+/gi, "[REDACTED]$1")
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[REDACTED_API_KEY]")
    .replace(/\bgsk_[A-Za-z0-9_-]{20,}\b/g, "[REDACTED_API_KEY]")
    .replace(/\b[a-z0-9_-]+\.[a-z0-9_-]+\.[a-z0-9_-]+\b/gi, "[REDACTED_JWT]")
    .slice(0, 400);
}

function providerError(provider, status, responseBody) {
  const label = PROVIDER_LABELS[provider];
  const providerName = provider.toUpperCase();
  const detail = redactProviderMessage(responseBody?.error?.message);
  const details = detail ? ` Details: ${detail}` : "";
  const providerCode = redactProviderMessage(responseBody?.error?.status || responseBody?.error?.code);
  const statusText = providerCode ? `HTTP ${status}, ${providerCode}` : `HTTP ${status}`;
  const transient = RETRYABLE_STATUS_CODES.has(status);

  switch (status) {
    case 400:
      return createAIError(
        `${label} rejected the generation request (${statusText}). Check the request configuration.${details}`,
        502,
        `${providerName}_REQUEST_REJECTED`,
      );
    case 401:
      return createAIError(
        `${label} rejected the configured API key (${statusText}). Verify ${PROVIDER_KEY_NAMES[provider]}.${details}`,
        503,
        `${providerName}_AUTHENTICATION_FAILED`,
      );
    case 403:
      return createAIError(
        `${label} denied access (${statusText}). Check API key permissions, project access, and billing.${details}`,
        503,
        `${providerName}_ACCESS_DENIED`,
      );
    case 404:
      return createAIError(
        `${label} could not find the configured model or endpoint (${statusText}). Verify the provider model and API access.${details}`,
        503,
        `${providerName}_MODEL_NOT_FOUND`,
      );
    case 408:
      return createAIError(
        `${label} timed out while processing the request (${statusText}). Try again.${details}`,
        504,
        `${providerName}_UPSTREAM_TIMEOUT`,
        { retryable: true, fallbackEligible: true },
      );
    case 429:
      return createAIError(
        `${label} rate limit or quota reached (${statusText}). Wait before retrying or check project usage.${details}`,
        429,
        `${providerName}_RATE_LIMITED`,
        { retryable: true, fallbackEligible: true },
      );
    case 500:
    case 502:
      return createAIError(
        `${label} returned a temporary upstream error (${statusText}). Try again shortly.${details}`,
        502,
        `${providerName}_UPSTREAM_ERROR`,
        { retryable: transient, fallbackEligible: transient },
      );
    case 503:
      return createAIError(
        `${label} is temporarily unavailable (${statusText}). Try again shortly.${details}`,
        503,
        `${providerName}_UNAVAILABLE`,
        { retryable: true, fallbackEligible: true },
      );
    case 504:
      return createAIError(
        `${label}'s upstream gateway timed out (${statusText}). Try again.${details}`,
        504,
        `${providerName}_UPSTREAM_TIMEOUT`,
        { retryable: true, fallbackEligible: true },
      );
    default:
      return createAIError(
        `${label} request failed (${statusText}).${details}`,
        502,
        `${providerName}_PROVIDER_ERROR`,
      );
  }
}

function extractGeminiText(responseBody) {
  const blockReason = responseBody?.promptFeedback?.blockReason;
  if (blockReason && blockReason !== "BLOCK_REASON_UNSPECIFIED") {
    throw createAIError(
      `Gemini blocked the prompt (${blockReason}). Review the input and try again.`,
      422,
      "AI_PROMPT_BLOCKED",
    );
  }

  const candidate = responseBody?.candidates?.[0];
  if (!candidate) return "";

  if (candidate.finishReason === "MAX_TOKENS") {
    throw createAIError(
      "Gemini reached the output token limit before completing its response.",
      502,
      "AI_OUTPUT_TRUNCATED",
    );
  }

  if (
    ["SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII"].includes(candidate.finishReason)
  ) {
    throw createAIError(
      `Gemini could not provide a response (${candidate.finishReason}). Review the input and try again.`,
      422,
      "AI_RESPONSE_BLOCKED",
    );
  }

  const parts = candidate.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .filter((part) => part && part.thought !== true && typeof part.text === "string")
    .map((part) => part.text)
    .join("")
    .trim();
}

function extractGroqText(responseBody) {
  const choice = responseBody?.choices?.[0];
  if (!choice) return "";
  if (choice.finish_reason === "length") {
    throw createAIError(
      "Groq reached the output token limit before completing its response.",
      502,
      "AI_OUTPUT_TRUNCATED",
    );
  }

  const message = choice.message;
  if (message?.refusal) {
    throw createAIError("Groq refused the request. Review the input and try again.", 422, "AI_RESPONSE_BLOCKED");
  }

  if (typeof message?.content === "string") return message.content.trim();
  if (Array.isArray(message?.content)) {
    return message.content
      .filter((part) => part && part.type === "text" && typeof part.text === "string")
      .map((part) => part.text)
      .join("")
      .trim();
  }
  return "";
}

function parseJsonText(text) {
  if (typeof text !== "string") {
    throw createAIError("The AI provider returned empty output.", 502, "AI_EMPTY_RESPONSE");
  }

  let cleaned = text.replace(/^\uFEFF/, "").trim();
  const fenced = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) cleaned = fenced[1].trim();
  if (!cleaned) throw createAIError("The AI provider returned empty output.", 502, "AI_EMPTY_RESPONSE");

  try {
    return JSON.parse(cleaned);
  } catch {
    throw createAIError("The AI provider returned malformed JSON.", 502, "AI_MALFORMED_RESPONSE");
  }
}

function retryDelay(retryNumber) {
  return 500 * (2 ** retryNumber) + Math.floor(Math.random() * 100);
}

function waitForRetry(delayMs, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason || new Error("The AI request timed out."));
    };

    signal.addEventListener("abort", onAbort, { once: true });
    if (signal.aborted) onAbort();
  });
}

function buildProviderRequest(provider, config, prompt, options) {
  if (provider === "gemini") {
    const generationConfig = {
      maxOutputTokens: options.maxOutputTokens || 2048,
      responseMimeType: "application/json",
    };
    const modelVersion = /^gemini-(\d+)\./i.exec(config.model);
    if (!modelVersion || Number(modelVersion[1]) < 3) {
      generationConfig.temperature =
        typeof options.temperature === "number" ? options.temperature : 0.2;
    }

    return {
      url: `${config.endpoint}/${encodeURIComponent(config.model)}:generateContent`,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": config.apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: String(prompt) }] }],
        generationConfig,
      }),
    };
  }

  return {
    url: config.endpoint,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: [{ role: "user", content: String(prompt) }],
      max_completion_tokens: options.maxOutputTokens || 2048,
      response_format: { type: "json_object" },
    }),
  };
}

async function requestWithProvider(provider, config, prompt, options) {
  const label = PROVIDER_LABELS[provider];
  if (!config.apiKey) {
    throw createAIError(
      `${label} is not configured on this server. Set ${PROVIDER_KEY_NAMES[provider]}.`,
      503,
      `${provider.toUpperCase()}_NOT_CONFIGURED`,
    );
  }

  const request = buildProviderRequest(provider, config, prompt, options);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs);

  try {
    for (let retryNumber = 0; ; retryNumber += 1) {
      let upstream;
      try {
        upstream = await fetch(request.url, {
          method: "POST",
          headers: request.headers,
          body: request.body,
          signal: controller.signal,
        });
      } catch (error) {
        if (controller.signal.aborted || error.name === "AbortError") {
          throw createAIError(
            `${label} request timed out.`,
            504,
            "AI_TIMEOUT",
            { retryable: true, fallbackEligible: true },
          );
        }
        if (retryNumber < MAX_RETRIES) {
          await waitForRetry(retryDelay(retryNumber), controller.signal);
          continue;
        }
        throw createAIError(
          `${label} could not be reached after retrying.`,
          502,
          `${provider.toUpperCase()}_NETWORK_ERROR`,
          { retryable: true, fallbackEligible: true },
        );
      }

      let responseBody;
      try {
        responseBody = await upstream.json();
      } catch {
        if (controller.signal.aborted) {
          throw createAIError(
            `${label} request timed out.`,
            504,
            "AI_TIMEOUT",
            { retryable: true, fallbackEligible: true },
          );
        }
        if (upstream.ok) {
          throw createAIError(
            `${label} returned an unreadable response.`,
            502,
            `${provider.toUpperCase()}_UNREADABLE_RESPONSE`,
          );
        }
      }

      if (!upstream.ok) {
        if (RETRYABLE_STATUS_CODES.has(upstream.status) && retryNumber < MAX_RETRIES) {
          await waitForRetry(retryDelay(retryNumber), controller.signal);
          continue;
        }
        throw providerError(provider, upstream.status, responseBody);
      }

      const text = provider === "gemini"
        ? extractGeminiText(responseBody)
        : extractGroqText(responseBody);
      if (!text) {
        throw createAIError(`${label} returned no text.`, 502, "AI_EMPTY_RESPONSE");
      }
      return text;
    }
  } catch (error) {
    if (controller.signal.aborted) {
      throw createAIError(
        `${label} request timed out.`,
        504,
        "AI_TIMEOUT",
        { retryable: true, fallbackEligible: true },
      );
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function generateText(prompt, options = {}) {
  if (!prompt || !String(prompt).trim()) {
    throw createAIError("A prompt is required.", 400, "AI_PROMPT_REQUIRED");
  }

  const primaryConfig = getProviderConfig(aiProvider);
  const fallbackProvider = aiProvider === "gemini" ? "groq" : "gemini";
  const fallbackConfig = getProviderConfig(fallbackProvider);
  const fallbackAvailable = aiFallbackEnabled && Boolean(fallbackConfig?.apiKey);
  const timeoutMs =
    Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : 30000;
  const startedAt = Date.now();
  const primaryTimeoutMs = fallbackAvailable ? Math.max(1, Math.floor(timeoutMs / 2)) : timeoutMs;

  try {
    return await requestWithProvider(aiProvider, primaryConfig, prompt, {
      ...options,
      timeoutMs: primaryTimeoutMs,
    });
  } catch (primaryError) {
    if (!fallbackAvailable || primaryError.fallbackEligible !== true) throw primaryError;

    const remainingTimeoutMs = timeoutMs - (Date.now() - startedAt);
    if (remainingTimeoutMs <= 0) throw primaryError;

    try {
      return await requestWithProvider(fallbackProvider, fallbackConfig, prompt, {
        ...options,
        timeoutMs: remainingTimeoutMs,
      });
    } catch (fallbackError) {
      fallbackError.message =
        `${PROVIDER_LABELS[aiProvider]} failed temporarily and ${PROVIDER_LABELS[fallbackProvider]} fallback also failed. ` +
        fallbackError.message;
      throw fallbackError;
    }
  }
}

async function generateJson(prompt, options = {}) {
  return parseJsonText(await generateText(prompt, options));
}

module.exports = { generateJson, generateText, parseJsonText };
