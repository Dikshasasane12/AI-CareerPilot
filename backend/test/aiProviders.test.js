const assert = require("node:assert/strict");
const { test } = require("node:test");

const configModules = [
  "../config/env",
  "../config/ai",
  "../services/aiService",
  "../services/interviewService",
].map((path) => require.resolve(path));

function loadAIService(t, provider, fallbackEnabled, groqApiKey = "test-only-groq-key") {
  const environmentKeys = [
    "AI_PROVIDER",
    "AI_FALLBACK_ENABLED",
    "GEMINI_API_KEY",
    "GEMINI_MODEL",
    "GROQ_API_KEY",
    "GROQ_MODEL",
  ];
  const originalEnvironment = Object.fromEntries(
    environmentKeys.map((key) => [key, process.env[key]]),
  );

  process.env.AI_PROVIDER = provider;
  process.env.AI_FALLBACK_ENABLED = String(fallbackEnabled);
  process.env.GEMINI_API_KEY = "test-only-gemini-key";
  process.env.GEMINI_MODEL = "gemini-3.8-flash";
  process.env.GROQ_API_KEY = groqApiKey;
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";
  for (const modulePath of configModules) delete require.cache[modulePath];

  const service = require("../services/aiService");
  const config = require("../config/ai");

  t.after(() => {
    for (const [key, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    for (const modulePath of configModules) delete require.cache[modulePath];
  });

  return { config, service };
}

function mockFetch(t, implementation) {
  const originalFetch = global.fetch;
  global.fetch = implementation;
  t.after(() => {
    global.fetch = originalFetch;
  });
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function groqResponse(content) {
  return { choices: [{ finish_reason: "stop", message: { content } }] };
}

function geminiResponse(text) {
  return { candidates: [{ content: { parts: [{ text }] } }] };
}

test("AI_PROVIDER selects Groq and sends its OpenAI-compatible JSON request", async (t) => {
  const { config, service } = loadAIService(t, "groq", false);
  let requestUrl;
  let requestOptions;
  let geminiRequests = 0;
  mockFetch(t, async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    if (url.startsWith("https://generativelanguage.googleapis.com/")) geminiRequests += 1;
    return jsonResponse(groqResponse("{\"selected\":\"groq\"}"));
  });

  const result = await service.generateJson("Return JSON.", { maxOutputTokens: 256 });
  const payload = JSON.parse(requestOptions.body);

  assert.deepEqual(result, { selected: "groq" });
  assert.equal(config.aiProvider, "groq");
  assert.deepEqual(config.getAIStatus(), {
    configured: true,
    model: "openai/gpt-oss-120b",
  });
  assert.equal(requestUrl, "https://api.groq.com/openai/v1/chat/completions");
  assert.equal(requestOptions.headers.Authorization, "Bearer test-only-groq-key");
  assert.deepEqual(payload.messages, [{ role: "user", content: "Return JSON." }]);
  assert.equal(payload.model, "openai/gpt-oss-120b");
  assert.equal(payload.max_completion_tokens, 256);
  assert.deepEqual(payload.response_format, { type: "json_object" });
  assert.equal(geminiRequests, 0);
});

test("all three AI feature services use Groq when it is selected", async (t) => {
  loadAIService(t, "groq", false);
  const { analyzeJobDescription } = require("../services/jobAnalyzerService");
  const { analyzeResumeAndJob } = require("../services/skillGapService");
  const {
    evaluateInterviewAnswer,
    generateInterviewQuestions,
  } = require("../services/interviewService");
  const outputs = [
    JSON.stringify({
      requiredSkills: ["React"],
      responsibilities: ["Build accessible user interfaces"],
      experienceRequirements: "Two years",
      summary: "Frontend engineering role",
      importantKeywords: ["accessibility"],
    }),
    JSON.stringify({
      candidateSkills: ["React"],
      requiredSkills: ["React", "TypeScript"],
      learningRoadmap: [{ topic: "TypeScript", priority: "High", estimatedDuration: "Two weeks" }],
    }),
    JSON.stringify({
      questions: [{ question: "How do you debug a UI defect?", category: "Technical" }],
    }),
    JSON.stringify({
      relevance: 8,
      correctness: 7,
      clarity: 9,
      completeness: 6,
      strengths: ["Clear explanation"],
      improvements: ["Add a measurable result"],
      suggestedAnswerPoints: ["State the outcome"],
    }),
  ];
  let groqRequests = 0;
  let geminiRequests = 0;
  mockFetch(t, async (url) => {
    if (url.startsWith("https://generativelanguage.googleapis.com/")) {
      geminiRequests += 1;
      return jsonResponse(geminiResponse("{\"wrongProvider\":true}"));
    }
    groqRequests += 1;
    return jsonResponse(groqResponse(outputs[groqRequests - 1]));
  });

  const job = await analyzeJobDescription({
    jobTitle: "Frontend Engineer",
    companyName: "Example Corp",
    jobDescription: "Build web interfaces and collaborate with product and design teams.",
  });
  const skillGap = await analyzeResumeAndJob({
    jobTitle: "Frontend Engineer",
    resumeText: "I have React experience building accessible web applications.",
    jobDescription: "The role requires React and TypeScript for a modern web application.",
  });
  const questions = await generateInterviewQuestions({
    jobRole: "Frontend Engineer",
    experienceLevel: "Mid-level",
    interviewType: "Technical",
    questionCount: 1,
  });
  const evaluation = await evaluateInterviewAnswer({
    jobRole: "Frontend Engineer",
    question: questions[0].question,
    answer: "I would reproduce the issue, inspect logs, isolate the change, and verify the fix.",
  });

  assert.deepEqual(job.requiredSkills, ["React"]);
  assert.equal(skillGap.matchPercentage, 50);
  assert.equal(questions[0].question, "How do you debug a UI defect?");
  assert.equal(evaluation.correctness, 7);
  assert.equal(groqRequests, 4);
  assert.equal(geminiRequests, 0);
});

test("live interview generation, follow-up, evaluation, and report use Groq only", async (t) => {
  loadAIService(t, "groq", false);
  const {
    evaluateLiveInterviewAnswer,
    generateLiveFollowUpQuestion,
    generateLiveInterviewQuestion,
    generateLivePerformanceReport,
  } = require("../services/interviewService");
  const outputs = [
    JSON.stringify({ question: "How do you approach a complex UI state problem?", category: "Technical" }),
    JSON.stringify({
      relevance: 8,
      correctness: 7,
      clarity: 9,
      completeness: 8,
      answerStructure: 8,
      strengths: ["Explains the trade-off"],
      improvements: ["Quantify the outcome"],
      suggestedAnswerPoints: ["Describe the context", "Explain the result"],
      suggestedAnswer: "Describe the context, decision, trade-off, and measured result.",
    }),
    JSON.stringify({ question: "Which trade-off did you make in that design?", category: "Technical" }),
    JSON.stringify({
      summary: "Clear reasoning with an opportunity to quantify impact.",
      strengths: ["Structured explanation"],
      areasForImprovement: ["Add outcome metrics"],
      recommendedTopics: ["UI state management"],
    }),
  ];
  const requestedUrls = [];
  mockFetch(t, async (url) => {
    requestedUrls.push(url);
    return jsonResponse(groqResponse(outputs[requestedUrls.length - 1]));
  });

  const firstQuestion = await generateLiveInterviewQuestion({
    jobRole: "Frontend Engineer",
    interviewType: "Mixed",
    difficulty: "Intermediate",
  });
  const evaluation = await evaluateLiveInterviewAnswer({
    jobRole: "Frontend Engineer",
    interviewType: "Mixed",
    difficulty: "Intermediate",
    question: firstQuestion.question,
    answer: "I isolate the state transition, reproduce it, and compare the user impact of each option.",
    previousQuestions: [firstQuestion],
  });
  const followUp = await generateLiveFollowUpQuestion({
    jobRole: "Frontend Engineer",
    interviewType: "Mixed",
    difficulty: "Intermediate",
    questions: [{ ...firstQuestion, answer: "I chose a reducer to keep updates predictable.", status: "Answered", evaluation }],
  });
  const report = await generateLivePerformanceReport({
    jobRole: "Frontend Engineer",
    interviewType: "Mixed",
    difficulty: "Intermediate",
    questions: [{ ...firstQuestion, answer: "I chose a reducer to keep updates predictable.", status: "Answered", evaluation }],
  });

  assert.equal(firstQuestion.status, "Pending");
  assert.equal(evaluation.answerStructure, 8);
  assert.equal(followUp.question, "Which trade-off did you make in that design?");
  assert.equal(report.overallScore, 8);
  assert.equal(report.technicalKnowledgeScore, 7);
  assert.equal(requestedUrls.length, 4);
  assert.ok(requestedUrls.every((url) => url === "https://api.groq.com/openai/v1/chat/completions"));
});

test("live interviews reject missing Groq configuration without trying another provider", async (t) => {
  loadAIService(t, "groq", false, "");
  const { generateLiveInterviewQuestion } = require("../services/interviewService");
  let requests = 0;
  mockFetch(t, async () => {
    requests += 1;
    return jsonResponse(geminiResponse("{\"mustNot\":\"run\"}"));
  });

  await assert.rejects(
    generateLiveInterviewQuestion({
      jobRole: "Frontend Engineer",
      interviewType: "Technical",
      difficulty: "Beginner",
    }),
    (error) =>
      error.code === "LIVE_AI_NOT_CONFIGURED" &&
      error.message.includes("GROQ_API_KEY") &&
      !error.message.includes("gsk_"),
  );
  assert.equal(requests, 0);
});

test("live interview requests fail closed if automatic provider fallback is enabled", async (t) => {
  loadAIService(t, "groq", true);
  const { generateLiveInterviewQuestion } = require("../services/interviewService");
  let requests = 0;
  mockFetch(t, async () => {
    requests += 1;
    return jsonResponse(geminiResponse("{\"mustNot\":\"run\"}"));
  });

  await assert.rejects(
    generateLiveInterviewQuestion({
      jobRole: "Frontend Engineer",
      interviewType: "Technical",
      difficulty: "Beginner",
    }),
    (error) => error.code === "LIVE_AI_CONFIGURATION",
  );
  assert.equal(requests, 0);
});

test("live interview does not fabricate a performance score when no answers were evaluated", async (t) => {
  loadAIService(t, "groq", false);
  const { generateLivePerformanceReport } = require("../services/interviewService");
  let requests = 0;
  mockFetch(t, async () => {
    requests += 1;
    return jsonResponse(groqResponse("{\"mustNot\":\"run\"}"));
  });

  const report = await generateLivePerformanceReport({
    jobRole: "Frontend Engineer",
    interviewType: "Technical",
    difficulty: "Beginner",
    questions: [{ question: "Explain a design choice.", status: "Pending" }],
  });

  assert.equal(report.overallScore, null);
  assert.match(report.summary, /No answers were evaluated/);
  assert.equal(requests, 0);
});

test("live interview service maps Groq failures to safe user messages", async (t) => {
  loadAIService(t, "groq", false);
  const { generateLiveInterviewQuestion } = require("../services/interviewService");
  let upstreamStatus = 503;
  let responseText = "";
  let simulatedTimeout = false;
  mockFetch(t, async () => {
    if (simulatedTimeout) throw Object.assign(new Error("provider request timed out"), { name: "AbortError" });
    if (upstreamStatus === 200) return jsonResponse(groqResponse(responseText));
    return jsonResponse({ error: { message: "gsk_sensitive-provider-detail" } }, upstreamStatus);
  });

  const request = () => generateLiveInterviewQuestion({
    jobRole: "Frontend Engineer",
    interviewType: "Technical",
    difficulty: "Beginner",
  });

  await assert.rejects(
    request(),
    (error) => error.statusCode === 503 && !error.message.includes("gsk_"),
  );

  upstreamStatus = 429;
  await assert.rejects(
    request(),
    (error) => error.statusCode === 429 && !error.message.includes("gsk_"),
  );

  upstreamStatus = 401;
  await assert.rejects(
    request(),
    (error) => error.statusCode === 503 && !error.message.includes("gsk_"),
  );

  upstreamStatus = 200;
  responseText = "{malformed";
  await assert.rejects(
    request(),
    (error) => error.statusCode === 502 && !error.message.includes("gsk_"),
  );

  responseText = "";
  await assert.rejects(
    request(),
    (error) => error.statusCode === 502 && /incomplete or invalid/i.test(error.message),
  );

  simulatedTimeout = true;
  await assert.rejects(
    request(),
    (error) => error.statusCode === 504 && /timed out/i.test(error.message),
  );
});

test("missing Groq configuration fails clearly without trying Gemini", async (t) => {
  const { config, service } = loadAIService(t, "groq", true, "");
  let requests = 0;
  mockFetch(t, async () => {
    requests += 1;
    return jsonResponse(geminiResponse("{\"mustNot\":\"run\"}"));
  });

  await assert.rejects(
    service.generateJson("Do not switch providers."),
    (error) =>
      error.code === "GROQ_NOT_CONFIGURED" &&
      error.message.includes("GROQ_API_KEY"),
  );
  assert.equal(config.getAIStatus().configured, false);
  assert.equal(requests, 0);
});

test("Gemini temporary 503 falls back to Groq only when enabled", async (t) => {
  const { config, service } = loadAIService(t, "gemini", true);
  let geminiAttempts = 0;
  let groqAttempts = 0;
  mockFetch(t, async (url) => {
    if (url.startsWith("https://generativelanguage.googleapis.com/")) {
      geminiAttempts += 1;
      return jsonResponse({ error: { status: "UNAVAILABLE" } }, 503);
    }
    groqAttempts += 1;
    return jsonResponse(groqResponse("{\"provider\":\"groq-fallback\"}"));
  });

  const result = await service.generateJson("Return JSON.");

  assert.deepEqual(result, { provider: "groq-fallback" });
  assert.equal(config.aiProvider, "gemini");
  assert.equal(config.aiFallbackEnabled, true);
  assert.ok(config.getProviderConfig("groq").apiKey);
  assert.equal(geminiAttempts, 3);
  assert.equal(groqAttempts, 1);
});

test("Groq network errors can fall back to Gemini", async (t) => {
  const { service } = loadAIService(t, "groq", true);
  let groqAttempts = 0;
  let geminiAttempts = 0;
  mockFetch(t, async (url) => {
    if (url === "https://api.groq.com/openai/v1/chat/completions") {
      groqAttempts += 1;
      throw new Error("temporary network failure");
    }
    geminiAttempts += 1;
    return jsonResponse(geminiResponse("{\"provider\":\"gemini-fallback\"}"));
  });

  const result = await service.generateJson("Return JSON.");

  assert.deepEqual(result, { provider: "gemini-fallback" });
  assert.equal(groqAttempts, 3);
  assert.equal(geminiAttempts, 1);
});

test("provider timeouts can fall back while the overall request budget remains", async (t) => {
  const { service } = loadAIService(t, "gemini", true);
  let geminiAttempts = 0;
  let groqAttempts = 0;
  mockFetch(t, async (url, { signal }) => {
    if (url.startsWith("https://generativelanguage.googleapis.com/")) {
      geminiAttempts += 1;
      return new Promise((resolve, reject) => {
        signal.addEventListener("abort", () => {
          reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
        }, { once: true });
      });
    }
    groqAttempts += 1;
    return jsonResponse(groqResponse("{\"provider\":\"groq-after-timeout\"}"));
  });

  const result = await service.generateJson("Return JSON.", { timeoutMs: 600 });

  assert.deepEqual(result, { provider: "groq-after-timeout" });
  assert.equal(geminiAttempts, 1);
  assert.equal(groqAttempts, 1);
});

test("authentication, invalid requests, and malformed JSON do not trigger fallback", async (t) => {
  const { service } = loadAIService(t, "gemini", true);
  let status = 401;
  let attempts = 0;
  mockFetch(t, async () => {
    attempts += 1;
    if (status === 200) return jsonResponse(geminiResponse("{not-json"));
    return jsonResponse({ error: { status: "REJECTED" } }, status);
  });

  await assert.rejects(
    service.generateText("  "),
    (error) => error.statusCode === 400 && error.code === "AI_PROMPT_REQUIRED",
  );
  assert.equal(attempts, 0);

  await assert.rejects(
    service.generateText("Do not fall back on auth failure."),
    (error) => error.code === "GEMINI_AUTHENTICATION_FAILED",
  );
  assert.equal(attempts, 1);

  status = 400;
  attempts = 0;
  await assert.rejects(
    service.generateText("Do not fall back on an invalid request."),
    (error) => error.code === "GEMINI_REQUEST_REJECTED",
  );
  assert.equal(attempts, 1);

  status = 200;
  attempts = 0;
  await assert.rejects(
    service.generateJson("Do not fall back on malformed JSON."),
    (error) => error.code === "AI_MALFORMED_RESPONSE",
  );
  assert.equal(attempts, 1);
});

test("Groq remains primary and does not fall back when fallback is disabled", async (t) => {
  const { config, service } = loadAIService(t, "groq", false);
  let attempts = 0;
  mockFetch(t, async (url) => {
    attempts += 1;
    assert.equal(url, "https://api.groq.com/openai/v1/chat/completions");
    return jsonResponse({ error: { status: "UNAVAILABLE" } }, 503);
  });

  await assert.rejects(
    service.generateText("Fallback is disabled."),
    (error) => error.code === "GROQ_UNAVAILABLE",
  );
  assert.equal(config.aiProvider, "groq");
  assert.equal(config.aiFallbackEnabled, false);
  assert.equal(attempts, 3);
});
