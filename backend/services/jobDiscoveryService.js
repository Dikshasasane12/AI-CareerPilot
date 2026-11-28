const provider = require("./jobs/jobsForceIndiaProvider");
const {
  PROVIDER,
  PROVIDER_NAME,
  normalizeCatalog,
  normalizeJob,
  normalizeSearchResult,
  toSavedJobRecord,
} = require("./jobs/jobNormalizer");
const { unexpectedProviderResponse } = require("./jobs/jobProviderError");

const CACHE_TTL_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 200;
const cache = new Map();
const providers = [
  {
    id: PROVIDER,
    name: PROVIDER_NAME,
    searchJobs: (filters) => provider.searchJobs(filters),
    getJob: (jobId) => provider.getJob(jobId),
    getCatalog: () => provider.getCatalog(),
    normalizeSearchResult,
    normalizeJob,
    normalizeCatalog,
  },
];

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return entry.value;
}

function setCached(key, value) {
  for (const [cacheKey, entry] of cache) {
    if (entry.expiresAt <= Date.now()) cache.delete(cacheKey);
  }
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

function stableFilters(filters) {
  return JSON.stringify(Object.fromEntries(Object.entries(filters).sort(([left], [right]) => left.localeCompare(right))));
}

function deduplicateJobs(jobs) {
  const seen = new Set();
  return jobs.filter((job) => {
    const identity = [
      job.title,
      job.companyName,
      job.locationLabel,
      job.postedDate,
    ].map((value) => String(value || "").trim().toLowerCase()).join("|");
    if (![job.title, job.companyName, job.locationLabel, job.postedDate].some((value) => String(value || "").trim())) return true;
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

async function searchProviders(filters, selectedProviders = providers) {
  const settled = await Promise.allSettled(selectedProviders.map(async (source) => {
    const data = await source.searchJobs(filters);
    const result = source.normalizeSearchResult ? source.normalizeSearchResult(data) : data;
    if (!result || !Array.isArray(result.jobs) || !result.pagination) {
      throw unexpectedProviderResponse();
    }
    return { source, result };
  }));
  const results = settled
    .filter((entry) => entry.status === "fulfilled")
    .map((entry) => entry.value);
  const failures = settled
    .map((entry, index) => entry.status === "rejected"
      ? { provider: selectedProviders[index].id, name: selectedProviders[index].name, error: entry.reason }
      : null)
    .filter(Boolean);

  if (results.length === 0) {
    const error = failures[0]?.error;
    if (error?.statusCode) throw error;
    throw unexpectedProviderResponse();
  }
  return { results, failures };
}

async function searchJobs(filters) {
  const key = `search:${stableFilters(filters)}`;
  const cached = getCached(key);
  if (cached) return cached;
  const selectedProviders = filters.provider && filters.provider !== "all"
    ? providers.filter((source) => source.id === filters.provider)
    : providers;
  if (selectedProviders.length === 0) {
    const error = new Error("Unsupported job source.");
    error.statusCode = 400;
    error.expose = true;
    throw error;
  }

  const { results, failures } = await searchProviders(filters, selectedProviders);
  const pageResults = results.map(({ result }) => result);
  const data = pageResults[0];
  const result = {
    jobs: deduplicateJobs(pageResults.flatMap((page) => page.jobs)),
    pagination: {
      total: pageResults.reduce((total, page) => total + page.pagination.total, 0),
      page: data.pagination.page,
      perPage: pageResults.reduce((total, page) => total + page.pagination.perPage, 0),
      hasMore: pageResults.some((page) => page.pagination.hasMore),
      nextPage: pageResults.find((page) => page.pagination.hasMore)?.pagination.nextPage || null,
    },
    notes: pageResults.flatMap((page) => page.notes || []),
    about: pageResults.length === 1 ? data.about : null,
    browseUrl: pageResults.length === 1 ? data.browseUrl : null,
    source: {
      provider: results.length === 1 ? results[0].source.id : undefined,
      name: results.length === 1 ? results[0].source.name : undefined,
      providers: results.map(({ source }) => ({ provider: source.id, name: source.name })),
    },
    providerFailures: failures.map(({ provider: providerId, name }) => ({ provider: providerId, name })),
  };
  setCached(key, result);
  return result;
}

async function getJobById(jobId, providerId = PROVIDER) {
  const source = providers.find((candidate) => candidate.id === providerId);
  if (!source) {
    const error = new Error("Unsupported job source.");
    error.statusCode = 400;
    error.expose = true;
    throw error;
  }

  const key = `job:${providerId}:${jobId}`;
  const cached = getCached(key);
  if (cached) return cached;
  let job;
  try {
    const data = await source.getJob(jobId);
    job = source.normalizeJob(data, true);
  } catch (error) {
    if (error?.statusCode) throw error;
    throw unexpectedProviderResponse();
  }
  setCached(key, job);
  return job;
}

async function getCatalog() {
  const cached = getCached("catalog");
  if (cached) return cached;
  try {
    const catalogs = await Promise.all(providers.map(async (source) => ({
      source,
      catalog: source.normalizeCatalog(await source.getCatalog()),
    })));
    const catalog = catalogs[0]?.catalog || { categories: [], cities: [], jobTypes: [], workModes: [] };
    const result = {
      ...catalog,
      providers: catalogs.map(({ source }) => ({ id: source.id, name: source.name })),
    };
    setCached("catalog", result);
    return result;
  } catch (error) {
    if (error?.statusCode) throw error;
    throw unexpectedProviderResponse();
  }
}

module.exports = {
  deduplicateJobs,
  getCatalog,
  getJobById,
  searchProviders,
  searchJobs,
  toSavedJobRecord,
};
