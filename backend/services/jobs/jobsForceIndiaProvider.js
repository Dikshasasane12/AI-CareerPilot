const { PROVIDER_ORIGIN } = require("./jobNormalizer");
const { createJobProviderError, unexpectedProviderResponse } = require("./jobProviderError");

const REQUEST_TIMEOUT_MS = 8000;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const API_BASE = `${PROVIDER_ORIGIN}/api/public/v1`;

async function request(path, query = {}) {
  const url = new URL(`${API_BASE}${path}`);
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
      redirect: "error",
    });

    if (!response.ok) {
      if (response.status === 404) {
        throw createJobProviderError("This job listing could not be found.", 404);
      }
      if (response.status === 410) {
        throw createJobProviderError("This job listing is no longer available.", 410);
      }
      if (response.status === 429) {
        throw createJobProviderError("The job service is temporarily rate-limiting requests. Please try again shortly.", 429);
      }
      throw createJobProviderError("The job service is temporarily unavailable.", 503);
    }

    const contentType = response.headers.get("content-type") || "";
    if (!/application\/(?:[\w.-]+\+)?json\b/i.test(contentType)) {
      throw unexpectedProviderResponse();
    }

    const contentLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_RESPONSE_BYTES) {
      throw unexpectedProviderResponse();
    }
    const text = await response.text();
    if (Buffer.byteLength(text, "utf8") > MAX_RESPONSE_BYTES) {
      throw unexpectedProviderResponse();
    }
    try {
      return JSON.parse(text);
    } catch {
      throw providerError("The job service returned an unexpected response.", 502);
    }
  } catch (error) {
    if (error?.isJobProviderError) throw error;
    if (error?.name === "AbortError") {
      throw createJobProviderError("The job service did not respond in time. Please try again.", 504);
    }
    throw createJobProviderError("The job service is temporarily unavailable.", 503);
  } finally {
    clearTimeout(timeout);
  }
}

function validateJobId(jobId) {
  if (typeof jobId !== "string" || !/^[a-z0-9][a-z0-9-]{0,199}$/i.test(jobId)) {
    throw createJobProviderError("Invalid external job ID.", 400);
  }
}

async function searchJobs(filters) {
  const query = {
    q: filters.q,
    city: filters.city,
    state: filters.state,
    category: filters.category,
    job_type: filters.jobType,
    work_mode: filters.workMode,
    fresher: filters.fresher ? true : undefined,
    experience_years: filters.experienceYears,
    page: filters.page,
    per_page: filters.perPage,
  };
  return request("/jobs", query);
}

async function getJob(jobId) {
  validateJobId(jobId);
  return request(`/jobs/${encodeURIComponent(jobId)}`);
}

async function getCatalog() {
  return request("/catalog");
}

module.exports = { getCatalog, getJob, searchJobs };
