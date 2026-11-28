const PROVIDER = "jobsforce-india";
const PROVIDER_NAME = "JobsForce India";
const PROVIDER_ORIGIN = "https://jobsforceindia.com";

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function optionalText(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function normalizeDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : value;
}

function safeProviderUrl(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      !["jobsforceindia.com", "www.jobsforceindia.com"].includes(url.hostname.toLowerCase()) ||
      url.username ||
      url.password
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function normalizeJob(job, includeDetails = false) {
  if (!isRecord(job) || typeof job.id !== "string" || !/^[a-z0-9][a-z0-9-]{0,199}$/i.test(job.id)) {
    throw new Error("Job provider returned an invalid listing.");
  }
  const title = optionalText(job.title);
  const sourceUrl = safeProviderUrl(job.url);
  const applyUrl = safeProviderUrl(job.apply_url);
  if (!title || title.length > 150 || !sourceUrl || !applyUrl) {
    throw new Error("Job provider returned an invalid listing.");
  }

  const hiring = isRecord(job.hiring) ? job.hiring : {};
  const rawLocation = isRecord(job.location) ? job.location : {};
  const location = {
    city: optionalText(rawLocation.city),
    state: optionalText(rawLocation.state),
    country: optionalText(rawLocation.country),
    remote: typeof rawLocation.remote === "boolean" ? rawLocation.remote : null,
  };
  const locationLabel = [location.city, location.state, location.country]
    .filter((part, index, parts) => part && parts.indexOf(part) === index)
    .join(", ") || null;
  const salary = isRecord(job.salary) ? job.salary : null;
  const experience = isRecord(job.experience) ? job.experience : null;

  const normalized = {
    id: job.id,
    provider: PROVIDER,
    providerName: PROVIDER_NAME,
    title,
    companyName: optionalText(hiring.display) || optionalText(hiring.name),
    hiringType: optionalText(hiring.type),
    location,
    locationLabel,
    jobType: optionalText(job.job_type)?.toLowerCase() || null,
    workMode: optionalText(job.work_mode)?.toLowerCase() || null,
    category: optionalText(job.category),
    salaryLabel: optionalText(salary?.label),
    experienceLabel: optionalText(experience?.label),
    experience: experience
      ? {
          minYears: typeof experience.min_years === "number" ? experience.min_years : null,
          maxYears: typeof experience.max_years === "number" ? experience.max_years : null,
          fresherFriendly: typeof experience.fresher_friendly === "boolean" ? experience.fresher_friendly : null,
        }
      : null,
    summary: optionalText(job.summary),
    postedDate: normalizeDate(job.posted_date),
    validThrough: normalizeDate(job.valid_through),
    sourceUrl,
    applyUrl,
  };

  if (includeDetails) {
    if (typeof job.description !== "string" || !Array.isArray(job.responsibilities) ||
      !Array.isArray(job.qualifications) || !Array.isArray(job.benefits) ||
      !Array.isArray(job.skills) || !Array.isArray(job.skills_preferred)) {
      throw new Error("Job provider returned an invalid detail response.");
    }
    normalized.description = job.description;
    normalized.responsibilities = job.responsibilities.filter((item) => typeof item === "string");
    normalized.qualifications = job.qualifications.filter((item) => typeof item === "string");
    normalized.benefits = job.benefits.filter((item) => typeof item === "string");
    normalized.skills = job.skills.filter((item) => typeof item === "string");
    normalized.skillsPreferred = job.skills_preferred.filter((item) => typeof item === "string");
  }

  return normalized;
}

function normalizeSearchResult(data) {
  if (
    !isRecord(data) ||
    !Array.isArray(data.results) ||
    !Number.isInteger(data.total) ||
    !Number.isInteger(data.page) ||
    !Number.isInteger(data.per_page)
  ) {
    throw new Error("Job provider returned an invalid search response.");
  }
  return {
    jobs: data.results.map((job) => normalizeJob(job)),
    pagination: {
      total: data.total,
      page: data.page,
      perPage: data.per_page,
      hasMore: data.has_more === true,
      nextPage: Number.isInteger(data.next_page) ? data.next_page : null,
    },
    notes: Array.isArray(data.notes) ? data.notes.filter((note) => typeof note === "string") : [],
    about: optionalText(data.about),
    browseUrl: safeProviderUrl(data.browse_url),
  };
}

function normalizeCatalog(data) {
  if (
    !isRecord(data) ||
    !Array.isArray(data.cities) ||
    !Array.isArray(data.categories) ||
    !Array.isArray(data.job_types) ||
    !Array.isArray(data.work_modes)
  ) {
    throw new Error("Job provider returned an invalid catalog.");
  }
  const names = (items, key) => items
    .filter(isRecord)
    .map((item) => optionalText(item[key]))
    .filter(Boolean);

  return {
    totalJobs: Number.isInteger(data.total_jobs) ? data.total_jobs : null,
    newestJob: normalizeDate(data.newest_job),
    cities: names(data.cities, "name"),
    categories: names(data.categories, "name"),
    jobTypes: names(data.job_types, "value"),
    workModes: names(data.work_modes, "value"),
  };
}

function toSavedJobRecord(job) {
  return {
    provider: job.provider,
    externalJobId: job.id,
    jobTitle: job.title,
    companyName: job.companyName || "",
    jobLocation: job.locationLabel || "",
    jobType: job.jobType,
    workMode: job.workMode,
    experienceLabel: job.experienceLabel,
    salaryLabel: job.salaryLabel,
    summary: job.summary || "",
    sourceUrl: job.sourceUrl,
    applyUrl: job.applyUrl,
    postedDate: job.postedDate ? new Date(`${job.postedDate}T00:00:00.000Z`) : null,
    validThrough: job.validThrough ? new Date(`${job.validThrough}T00:00:00.000Z`) : null,
  };
}

module.exports = {
  PROVIDER,
  PROVIDER_NAME,
  PROVIDER_ORIGIN,
  normalizeCatalog,
  normalizeJob,
  normalizeSearchResult,
  safeProviderUrl,
  toSavedJobRecord,
};
