const assert = require("node:assert/strict");
const { test } = require("node:test");
const { validationResult } = require("express-validator");
const mongoose = require("mongoose");
const User = require("../models/User");
const JobApplication = require("../models/JobApplication");
const SavedJob = require("../models/SavedJob");
const { connectDB } = require("../config/db");
const { mongoUri } = require("../config/env");
const provider = require("../services/jobs/jobsForceIndiaProvider");
const normalizer = require("../services/jobs/jobNormalizer");
const service = require("../services/jobDiscoveryService");

const sampleListing = {
  id: "software-engineer-bengaluru",
  title: "Software Engineer",
  hiring: {
    type: "agency",
    name: "JobsForce India",
    employer: "confidential",
    display: "JobsForce India (recruiting for a confidential client)",
  },
  location: { city: "Bengaluru", state: "Karnataka", country: "India", remote: false },
  work_mode: "hybrid",
  job_type: "full-time",
  category: "IT",
  salary: { label: "₹40,000–60,000 a month" },
  experience: { min_years: 1, max_years: 3, label: "1–3 yrs", fresher_friendly: true },
  summary: "Build and maintain software applications.",
  posted_date: "2026-10-24",
  valid_through: "2026-12-08",
  url: "https://jobsforceindia.com/jobs/software-engineer-bengaluru",
  apply_url: "https://jobsforceindia.com/apply/software-engineer-bengaluru",
};

const sampleDetail = {
  ...sampleListing,
  description: "Develop software with a cross-functional team.",
  responsibilities: ["Develop software"],
  qualifications: ["Programming experience"],
  benefits: ["Career growth"],
  skills: ["JavaScript"],
  skills_preferred: ["Cloud services"],
};

function jsonResponse(data, status = 200) {
  const text = typeof data === "string" ? data : JSON.stringify(data);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get(name) {
        return name.toLowerCase() === "content-type" ? "application/json" : null;
      },
    },
    text: async () => text,
  };
}

function stubFetch(t, implementation) {
  const originalFetch = global.fetch;
  global.fetch = implementation;
  t.after(() => {
    global.fetch = originalFetch;
  });
}

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

async function validationErrors(rules, req) {
  await Promise.all(rules.map((rule) => rule.run(req)));
  return validationResult(req).array();
}

test("JobsForce India search maps filters, pagination, attribution, and confidential hiring", async (t) => {
  let requestedUrl;
  stubFetch(t, async (url) => {
    requestedUrl = new URL(url);
    return jsonResponse({
      total: 1,
      page: 2,
      per_page: 10,
      has_more: false,
      next_page: null,
      notes: [],
      about: "Open job listings.",
      browse_url: null,
      results: [sampleListing],
    });
  });

  const filters = {
    q: "software engineer",
    city: "Bengaluru",
    state: "Karnataka",
    category: "IT",
    jobType: "full-time",
    workMode: "hybrid",
    fresher: true,
    experienceYears: 2,
    page: 2,
    perPage: 10,
  };
  const response = await provider.searchJobs(filters);
  const result = normalizer.normalizeSearchResult(response);

  assert.equal(requestedUrl.origin, "https://jobsforceindia.com");
  assert.equal(requestedUrl.pathname, "/api/public/v1/jobs");
  assert.equal(requestedUrl.searchParams.get("q"), "software engineer");
  assert.equal(requestedUrl.searchParams.get("experience_years"), "2");
  assert.equal(requestedUrl.searchParams.get("fresher"), "true");
  assert.equal(result.pagination.page, 2);
  assert.equal(result.jobs[0].provider, "jobsforce-india");
  assert.equal(result.jobs[0].companyName, sampleListing.hiring.display);
  assert.equal(result.jobs[0].sourceUrl, sampleListing.url);
  assert.equal(result.jobs[0].applyUrl, sampleListing.apply_url);
  assert.equal(result.jobs[0].locationLabel, "Bengaluru, Karnataka, India");
});

test("job details normalize responsibilities, qualifications, benefits, and skills", async (t) => {
  stubFetch(t, async () => jsonResponse(sampleDetail));
  const response = await provider.getJob(sampleDetail.id);
  const job = normalizer.normalizeJob(response, true);

  assert.equal(job.description, sampleDetail.description);
  assert.deepEqual(job.responsibilities, sampleDetail.responsibilities);
  assert.deepEqual(job.qualifications, sampleDetail.qualifications);
  assert.deepEqual(job.skills, sampleDetail.skills);
  assert.deepEqual(job.skillsPreferred, sampleDetail.skills_preferred);
  assert.equal(job.validThrough, "2026-12-08");
});

test("provider catalog returns the documented filters", () => {
  const catalog = normalizer.normalizeCatalog({
    total_jobs: 12,
    newest_job: "2026-11-26",
    cities: [{ name: "Pune", jobs: 5 }],
    categories: [{ name: "IT", jobs: 8 }],
    job_types: [{ value: "internship", jobs: 3 }],
    work_modes: [{ value: "remote", jobs: 4 }],
  });
  assert.deepEqual(catalog.cities, ["Pune"]);
  assert.deepEqual(catalog.categories, ["IT"]);
  assert.deepEqual(catalog.jobTypes, ["internship"]);
  assert.deepEqual(catalog.workModes, ["remote"]);
});

test("unsafe provider URLs and malformed responses fail closed", async (t) => {
  const unsafe = { ...sampleDetail, apply_url: "javascript:alert(1)" };
  stubFetch(t, async () => jsonResponse(unsafe));
  await assert.rejects(service.getJobById(unsafe.id), { statusCode: 502 });

  const secondOriginalFetch = global.fetch;
  global.fetch = async () => jsonResponse({ results: "not-an-array", total: 0, page: 1, per_page: 10 });
  t.after(() => {
    global.fetch = secondOriginalFetch;
  });
  await assert.rejects(
    service.searchJobs({ q: `malformed-${Date.now()}`, page: 1, perPage: 10 }),
    { statusCode: 502 },
  );
});

test("provider 429, 410, network timeout, and invalid IDs get safe errors", async (t) => {
  stubFetch(t, async () => jsonResponse({ error: "provider internal detail" }, 429));
  await assert.rejects(provider.searchJobs({ page: 1, perPage: 10 }), (error) => {
    assert.equal(error.statusCode, 429);
    assert.equal(error.expose, true);
    assert.equal(error.message.includes("internal detail"), false);
    return true;
  });

  global.fetch = async () => jsonResponse({}, 410);
  await assert.rejects(provider.getJob(sampleDetail.id), { statusCode: 410 });

  global.fetch = async () => {
    const error = new Error("request aborted");
    error.name = "AbortError";
    throw error;
  };
  await assert.rejects(provider.getCatalog(), { statusCode: 504 });

  let fetchCalled = false;
  global.fetch = async () => {
    fetchCalled = true;
    return jsonResponse({});
  };
  await assert.rejects(provider.getJob("../internal"), { statusCode: 400 });
  assert.equal(fetchCalled, false);
});

test("identical live searches use the short-lived cache", async (t) => {
  let calls = 0;
  stubFetch(t, async () => {
    calls += 1;
    return jsonResponse({
      total: 1,
      page: 1,
      per_page: 10,
      has_more: false,
      next_page: null,
      notes: [],
      about: "Open job listings.",
      browse_url: null,
      results: [sampleListing],
    });
  });
  const query = `cache-${Date.now()}`;
  const first = await service.searchJobs({ q: query, page: 1, perPage: 10 });
  const second = await service.searchJobs({ q: query, page: 1, perPage: 10 });

  assert.equal(calls, 1);
  assert.deepEqual(second.jobs, first.jobs);
});

test("registered provider metadata is exposed and selectable for discovery", async (t) => {
  stubFetch(t, async (url) => {
    const requestUrl = new URL(url);
    if (requestUrl.pathname.endsWith("/catalog")) {
      return jsonResponse({
        cities: [],
        categories: [],
        job_types: [],
        work_modes: [],
      });
    }
    return jsonResponse({
      total: 1,
      page: 1,
      per_page: 10,
      has_more: false,
      next_page: null,
      results: [sampleListing],
    });
  });

  const catalog = await service.getCatalog();
  const result = await service.searchJobs({
    provider: "jobsforce-india",
    q: `provider-filter-${Date.now()}`,
    page: 1,
    perPage: 10,
  });

  assert.deepEqual(catalog.providers, [{ id: "jobsforce-india", name: "JobsForce India" }]);
  assert.equal(result.source.provider, "jobsforce-india");
  assert.equal(result.jobs.length, 1);
});

test("provider searches keep successful sources available when another source fails", async () => {
  const successfulResult = normalizer.normalizeSearchResult({
    total: 1,
    page: 1,
    per_page: 10,
    has_more: false,
    next_page: null,
    results: [sampleListing],
  });
  const { results, failures } = await service.searchProviders(
    { page: 1, perPage: 10 },
    [
      { id: "available", name: "Available source", searchJobs: async () => successfulResult },
      { id: "unavailable", name: "Unavailable source", searchJobs: async () => { throw new Error("offline"); } },
    ],
  );

  assert.equal(results.length, 1);
  assert.equal(results[0].result.jobs[0].id, sampleListing.id);
  assert.deepEqual(failures.map(({ provider }) => provider), ["unavailable"]);
});

test("provider results deduplicate listings with matching title, company, location, and date", () => {
  const first = normalizer.normalizeJob(sampleListing);
  const duplicate = { ...first, id: "duplicate-provider-id", provider: "another-source" };
  assert.equal(service.deduplicateJobs([first, duplicate]).length, 1);
});

test("discovery filters and tracker handoff require valid values and explicit submission confirmation", async () => {
  const { searchRules } = require("../controllers/jobDiscoveryController");
  const { saveJobRules } = require("../controllers/savedJobController");
  const { trackFromJobRules } = require("../controllers/applicationController");

  const invalidSearch = {
    query: { page: "11", workMode: "unknown", experienceYears: "999" },
    params: {},
    body: {},
  };
  assert.equal((await validationErrors(searchRules, invalidSearch)).length, 3);

  const invalidProvider = { query: { provider: "unregistered-source" }, params: {}, body: {} };
  assert.equal((await validationErrors(searchRules, invalidProvider)).length, 1);

  const invalidSave = { query: {}, params: {}, body: { provider: "arbitrary", jobId: "../internal" } };
  assert.equal((await validationErrors(saveJobRules, invalidSave)).length, 2);

  const unconfirmedTrack = {
    query: {},
    params: {},
    body: { provider: "jobsforce-india", jobId: sampleDetail.id, confirmedApplied: false },
  };
  assert.equal((await validationErrors(trackFromJobRules, unconfirmedTrack)).length, 1);
});

test("job models retain backward compatibility and define user-scoped unique indexes", () => {
  const applicationIndexes = JobApplication.schema.indexes();
  const sourceUniqueIndex = applicationIndexes.find(([fields, options]) =>
    fields.sourceJobId && options?.unique === true);
  assert.ok(sourceUniqueIndex);
  assert.deepEqual(sourceUniqueIndex[1].partialFilterExpression, { sourceJobId: { $type: "string" } });

  const savedUniqueIndex = SavedJob.schema.indexes().find(([fields, options]) =>
    fields.externalJobId && options?.unique === true);
  assert.ok(savedUniqueIndex);
  assert.deepEqual(savedUniqueIndex[0], { user: 1, provider: 1, externalJobId: 1 });
});

test("saved-job ownership, duplicate prevention, and confirmed application tracking persist", { skip: !mongoUri }, async (t) => {
  await connectDB(mongoUri);
  const originalGetJob = service.getJobById;
  service.getJobById = async () => normalizer.normalizeJob(sampleDetail, true);

  const savedControllerPath = require.resolve("../controllers/savedJobController");
  const applicationControllerPath = require.resolve("../controllers/applicationController");
  delete require.cache[savedControllerPath];
  delete require.cache[applicationControllerPath];
  const savedController = require(savedControllerPath);
  const applicationController = require(applicationControllerPath);
  let users = [];

  try {
    await SavedJob.init();
    await JobApplication.init();
    users = await User.create([
      { fullName: "Job Owner", email: `job-owner-${Date.now()}@example.test`, password: "JobOwnerPass1" },
      { fullName: "Other User", email: `job-other-${Date.now()}@example.test`, password: "OtherUserPass1" },
    ]);

    const owner = users[0];
    const other = users[1];
    const saveRequest = { user: owner, body: { provider: "jobsforce-india", jobId: sampleDetail.id } };
    const firstSave = responseRecorder();
    await savedController.saveJob(saveRequest, firstSave, (error) => { throw error; });
    assert.equal(firstSave.statusCode, 201);

    const duplicateSave = responseRecorder();
    await savedController.saveJob(saveRequest, duplicateSave, (error) => { throw error; });
    assert.equal(duplicateSave.statusCode, 200);
    assert.equal(duplicateSave.body.data.alreadySaved, true);
    assert.equal(await SavedJob.countDocuments({ user: owner._id }), 1);

    const ownerList = responseRecorder();
    await savedController.getSavedJobs({ user: owner }, ownerList, (error) => { throw error; });
    const otherList = responseRecorder();
    await savedController.getSavedJobs({ user: other }, otherList, (error) => { throw error; });
    assert.equal(ownerList.body.data.savedJobs.length, 1);
    assert.equal(otherList.body.data.savedJobs.length, 0);

    const removeByOther = responseRecorder();
    await savedController.deleteSavedJob({
      user: other,
      params: { id: firstSave.body.data.savedJob._id.toString() },
    }, removeByOther, (error) => { throw error; });
    assert.equal(removeByOther.statusCode, 404);

    const unconfirmed = responseRecorder();
    await applicationController.trackFromJob({
      user: owner,
      body: { provider: "jobsforce-india", jobId: sampleDetail.id, confirmedApplied: false },
    }, unconfirmed, (error) => { throw error; });
    assert.equal(unconfirmed.statusCode, 400);
    assert.equal(await JobApplication.countDocuments({ user: owner._id }), 0);

    const trackRequest = {
      user: owner,
      body: { provider: "jobsforce-india", jobId: sampleDetail.id, confirmedApplied: true },
    };
    const tracked = responseRecorder();
    await applicationController.trackFromJob(trackRequest, tracked, (error) => { throw error; });
    assert.equal(tracked.statusCode, 201);
    assert.equal(tracked.body.data.application.status, "Applied");
    assert.equal(tracked.body.data.application.sourceUrl, sampleDetail.url);

    const duplicateTrack = responseRecorder();
    await applicationController.trackFromJob(trackRequest, duplicateTrack, (error) => { throw error; });
    assert.equal(duplicateTrack.statusCode, 200);
    assert.equal(duplicateTrack.body.data.alreadyTracked, true);
    assert.equal(await JobApplication.countDocuments({ user: owner._id }), 1);
    assert.equal(
      await JobApplication.findOne({ sourceJobId: sampleDetail.id, user: other._id }),
      null,
    );
  } finally {
    service.getJobById = originalGetJob;
    delete require.cache[savedControllerPath];
    delete require.cache[applicationControllerPath];
    if (users.length > 0) {
      await SavedJob.deleteMany({ user: { $in: users.map((user) => user._id) } });
      await JobApplication.deleteMany({ user: { $in: users.map((user) => user._id) } });
      await User.deleteMany({ _id: { $in: users.map((user) => user._id) } });
    }
    await mongoose.disconnect();
  }
});
