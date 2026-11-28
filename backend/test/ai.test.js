const assert = require("node:assert/strict");
const { test } = require("node:test");

process.env.GEMINI_API_KEY = "test-only-api-key";
process.env.GEMINI_MODEL = "gemini-3.8-flash";
process.env.AI_PROVIDER = "gemini";
process.env.AI_FALLBACK_ENABLED = "false";

const { generateJson, generateText, parseJsonText } = require("../services/aiService");
const { analyzeAndSave } = require("../controllers/jobController");
const JobAnalysis = require("../models/JobAnalysis");
const { analyzeJobDescription } = require("../services/jobAnalyzerService");
const { analyzeResumeAndJob } = require("../services/skillGapService");
const {
  evaluateInterviewAnswer,
  generateInterviewQuestions,
} = require("../services/interviewService");
const { errorHandler } = require("../middleware/errorMiddleware");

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

function generatedResponse(text) {
  return {
    candidates: [{
      content: {
        parts: [
          { text: "internal reasoning should not be parsed", thought: true },
          { text },
        ],
      },
    }],
  };
}

test("AI JSON parser accepts plain JSON", () => {
  assert.deepEqual(parseJsonText("{\"provider\":\"gemini\",\"ok\":true}"), {
    provider: "gemini",
    ok: true,
  });
});

test("AI JSON parser accepts fenced JSON", () => {
  assert.deepEqual(parseJsonText("```json\n{\"provider\":\"gemini\",\"ok\":true}\n```"), {
    provider: "gemini",
    ok: true,
  });
});

test("AI JSON parser rejects malformed provider output", () => {
  assert.throws(
    () => parseJsonText("{not valid json"),
    (error) => error.code === "AI_MALFORMED_RESPONSE",
  );
});

test("Gemini successful response uses the generateContent JSON request format", async (t) => {
  let requestUrl;
  let requestOptions;
  mockFetch(t, async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    return jsonResponse(generatedResponse("{\"ok\":true}"));
  });

  const result = await generateJson("Return JSON.", { temperature: 0.1 });
  const payload = JSON.parse(requestOptions.body);

  assert.deepEqual(result, { ok: true });
  assert.equal(
    requestUrl,
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
  );
  assert.equal(requestOptions.method, "POST");
  assert.equal(requestOptions.headers["x-goog-api-key"], "test-only-api-key");
  assert.deepEqual(payload.contents, [{ role: "user", parts: [{ text: "Return JSON." }] }]);
  assert.equal(payload.generationConfig.responseMimeType, "application/json");
  assert.equal(payload.generationConfig.temperature, undefined);
});

test("Gemini 503 is retried a bounded number of times and reported as unavailable", async (t) => {
  let attempts = 0;
  mockFetch(t, async () => {
    attempts += 1;
    return jsonResponse({ error: { status: "UNAVAILABLE", message: "Temporarily unavailable." } }, 503);
  });

  await assert.rejects(
    generateText("Try again."),
    (error) =>
      error.statusCode === 503 &&
      error.code === "GEMINI_UNAVAILABLE" &&
      error.message.includes("UNAVAILABLE"),
  );
  assert.equal(attempts, 3);
});

test("Gemini 429 is retried and preserves its rate-limit status", async (t) => {
  let attempts = 0;
  mockFetch(t, async () => {
    attempts += 1;
    return jsonResponse({ error: { status: "RESOURCE_EXHAUSTED" } }, 429);
  });

  await assert.rejects(
    generateText("Try later."),
    (error) => error.statusCode === 429 && error.code === "GEMINI_RATE_LIMITED",
  );
  assert.equal(attempts, 3);
});

test("Gemini invalid API key is not retried or confused with application auth", async (t) => {
  let attempts = 0;
  mockFetch(t, async () => {
    attempts += 1;
    return jsonResponse({ error: { status: "UNAUTHENTICATED" } }, 401);
  });

  await assert.rejects(
    generateText("Do not retry."),
    (error) =>
      error.statusCode === 503 &&
      error.code === "GEMINI_AUTHENTICATION_FAILED" &&
      error.message.includes("GEMINI_API_KEY"),
  );
  assert.equal(attempts, 1);
});

test("Gemini non-retryable request errors retain a useful provider detail", async (t) => {
  let attempts = 0;
  mockFetch(t, async () => {
    attempts += 1;
    return jsonResponse({ error: { message: "Invalid generation configuration." } }, 400);
  });

  await assert.rejects(
    generateText("Invalid request."),
    (error) =>
      error.statusCode === 502 &&
      error.code === "GEMINI_REQUEST_REJECTED" &&
      error.message.includes("Invalid generation configuration."),
  );
  assert.equal(attempts, 1);
});

test("Gemini access and server errors are mapped without retrying permanent failures", async (t) => {
  const cases = [
    { upstreamStatus: 403, statusCode: 503, code: "GEMINI_ACCESS_DENIED", attempts: 1 },
    { upstreamStatus: 404, statusCode: 503, code: "GEMINI_MODEL_NOT_FOUND", attempts: 1 },
    { upstreamStatus: 500, statusCode: 502, code: "GEMINI_UPSTREAM_ERROR", attempts: 3 },
    { upstreamStatus: 502, statusCode: 502, code: "GEMINI_UPSTREAM_ERROR", attempts: 3 },
  ];
  let upstreamStatus;
  let attempts = 0;
  mockFetch(t, async () => {
    attempts += 1;
    return jsonResponse({ error: { status: "UPSTREAM_ERROR" } }, upstreamStatus);
  });

  for (const testCase of cases) {
    upstreamStatus = testCase.upstreamStatus;
    attempts = 0;
    await assert.rejects(
      generateText("Map provider status."),
      (error) =>
        error.statusCode === testCase.statusCode &&
        error.code === testCase.code &&
        error.message.includes(`HTTP ${testCase.upstreamStatus}`),
    );
    assert.equal(attempts, testCase.attempts);
  }
});

test("production error handling exposes safe AI messages without changing response shape", (t) => {
  const previousEnvironment = process.env.NODE_ENV;
  const originalConsoleError = console.error;
  process.env.NODE_ENV = "production";
  console.error = () => {};
  t.after(() => {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
    console.error = originalConsoleError;
  });

  const response = {
    statusCode: 0,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  errorHandler(
    Object.assign(new Error("Gemini is temporarily unavailable (HTTP 503)."), {
      statusCode: 503,
      expose: true,
    }),
    { method: "POST", path: "/api/job-analysis/analyze" },
    response,
    () => {},
  );

  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.body, {
    success: false,
    message: "Gemini is temporarily unavailable (HTTP 503).",
    errors: [],
  });
});

test("Gemini malformed and empty text responses are reported explicitly", async (t) => {
  let responseNumber = 0;
  mockFetch(t, async () => {
    responseNumber += 1;
    if (responseNumber === 1) return jsonResponse(generatedResponse("{invalid"));
    return jsonResponse({ candidates: [{ content: { parts: [{ text: "" }] } }] });
  });
  await assert.rejects(
    generateJson("Malformed output."),
    (error) => error.code === "AI_MALFORMED_RESPONSE",
  );

  await assert.rejects(
    generateText("Empty output."),
    (error) => error.code === "AI_EMPTY_RESPONSE",
  );
});

test("Gemini request timeout is returned as 504", async (t) => {
  mockFetch(t, (_url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => {
      reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
    }, { once: true });
  }));

  await assert.rejects(
    generateText("Wait for timeout.", { timeoutMs: 10 }),
    (error) => error.statusCode === 504 && error.code === "AI_TIMEOUT",
  );
});

test("job analyzer sends its input and normalizes Gemini results", async (t) => {
  let requestPrompt = "";
  mockFetch(t, async (_url, options) => {
    const request = JSON.parse(options.body);
    requestPrompt = request.contents[0].parts[0].text;
    return jsonResponse(generatedResponse(JSON.stringify({
      requiredSkills: ["React"],
      responsibilities: ["Build accessible interfaces"],
      experienceRequirements: "Two years",
      summary: "Frontend role",
      importantKeywords: ["accessibility"],
    })));
  });

  const result = await analyzeJobDescription({
    jobTitle: "Frontend Engineer",
    companyName: "Example Corp",
    jobDescription: "Build web interfaces and collaborate with product and design teams.",
  });

  assert.ok(requestPrompt.includes("Frontend Engineer"));
  assert.ok(requestPrompt.includes("Build web interfaces"));
  assert.deepEqual(result.requiredSkills, ["React"]);
  assert.deepEqual(result.responsibilities, ["Build accessible interfaces"]);
  assert.equal(result.experienceRequirements, "Two years");
});

test("skill-gap analyzer uses resume and role inputs and returns computed comparison", async (t) => {
  let requestPrompt = "";
  mockFetch(t, async (_url, options) => {
    const request = JSON.parse(options.body);
    requestPrompt = request.contents[0].parts[0].text;
    return jsonResponse(generatedResponse(JSON.stringify({
      candidateSkills: ["React", "JavaScript"],
      requiredSkills: ["React", "TypeScript"],
      learningRoadmap: [{ topic: "TypeScript", priority: "High", estimatedDuration: "Two weeks" }],
    })));
  });

  const result = await analyzeResumeAndJob({
    jobTitle: "Frontend Engineer",
    resumeText: "I have React and JavaScript experience building accessible web applications.",
    jobDescription: "The role requires React and TypeScript skills for a modern web application.",
  });

  assert.ok(requestPrompt.includes("I have React and JavaScript experience"));
  assert.ok(requestPrompt.includes("The role requires React and TypeScript"));
  assert.equal(result.matchPercentage, 50);
  assert.deepEqual(result.matchingSkills, ["React"]);
  assert.deepEqual(result.missingSkills, ["TypeScript"]);
  assert.equal(result.learningRoadmap[0].topic, "TypeScript");
});

test("interview coach generates questions and evaluates submitted answers", async (t) => {
  const requestPrompts = [];
  let call = 0;
  mockFetch(t, async (_url, options) => {
    requestPrompts.push(JSON.parse(options.body).contents[0].parts[0].text);
    call += 1;
    if (call === 1) {
      return jsonResponse(generatedResponse(JSON.stringify({
        questions: [{ question: "How do you diagnose a production UI defect?", category: "Technical" }],
      })));
    }
    return jsonResponse(generatedResponse(JSON.stringify({
      relevance: 8,
      correctness: 7,
      clarity: 9,
      completeness: 6,
      strengths: ["Explains a structured debugging approach."],
      improvements: ["Include a measurable outcome."],
      suggestedAnswerPoints: ["Describe the result."],
    })));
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
    answer: "I would reproduce the issue, inspect browser logs, isolate the change, and verify a fix.",
  });

  assert.equal(questions[0].question, "How do you diagnose a production UI defect?");
  assert.ok(requestPrompts[0].includes("Frontend Engineer"));
  assert.ok(requestPrompts[1].includes("I would reproduce the issue"));
  assert.equal(evaluation.relevance, 8);
  assert.equal(evaluation.correctness, 7);
  assert.deepEqual(evaluation.improvements, ["Include a measurable outcome."]);
});

test("job analysis database save failures reach the centralized error handler", async (t) => {
  const originalCreate = JobAnalysis.create;
  const databaseFailure = new Error("database save failed");
  let nextError;
  JobAnalysis.create = async () => {
    throw databaseFailure;
  };
  mockFetch(t, async () => jsonResponse(generatedResponse(JSON.stringify({
    requiredSkills: ["React"],
    responsibilities: ["Build interfaces"],
    experienceRequirements: "Two years",
    summary: "Frontend role",
    importantKeywords: [],
  }))));

  try {
    await analyzeAndSave(
      {
        body: {
          jobTitle: "Frontend Engineer",
          companyName: "",
          jobDescription: "Build web interfaces and collaborate with product and design teams.",
        },
        user: { _id: "507f1f77bcf86cd799439011" },
      },
      {},
      (error) => { nextError = error; },
    );
    assert.equal(nextError, databaseFailure);
  } finally {
    JobAnalysis.create = originalCreate;
  }
});
