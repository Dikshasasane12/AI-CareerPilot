const { query, param } = require("express-validator");
const rateLimit = require("express-rate-limit");
const { getCatalog, getJobById, searchJobs } = require("../services/jobDiscoveryService");

const jobProviderLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 100,
  keyGenerator: () => "jobsforce-india-provider",
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many job-discovery requests. Please try again shortly.",
    errors: [],
  },
});

const searchRules = [
  query("q").optional().isString().trim().isLength({ max: 200 }).withMessage("Search text cannot exceed 200 characters."),
  query("city").optional().isString().trim().isLength({ max: 80 }).withMessage("City cannot exceed 80 characters."),
  query("state").optional().isString().trim().isLength({ max: 80 }).withMessage("State cannot exceed 80 characters."),
  query("category").optional().isString().trim().isLength({ max: 80 }).withMessage("Category cannot exceed 80 characters."),
  query("provider").optional().isIn(["all", "jobsforce-india"]).withMessage("Invalid job source."),
  query("jobType").optional().isIn(["full-time", "part-time", "internship", "contract", "temporary"]).withMessage("Invalid employment type."),
  query("workMode").optional().isIn(["remote", "hybrid", "onsite"]).withMessage("Invalid work mode."),
  query("fresher").optional().isIn(["true", "false"]).withMessage("Fresher filter must be true or false."),
  query("experienceYears").optional().isFloat({ min: 0, max: 50 }).withMessage("Experience years must be between 0 and 50."),
  query("page").optional().isInt({ min: 1, max: 10 }).withMessage("Page must be between 1 and 10."),
  query("perPage").optional().isInt({ min: 1, max: 20 }).withMessage("Results per page must be between 1 and 20."),
];

const jobIdRules = [
  param("id").matches(/^[a-z0-9][a-z0-9-]{0,199}$/i).withMessage("Invalid external job ID."),
];

async function searchDiscoveredJobs(req, res, next) {
  try {
    const filters = {
      q: req.query.q || undefined,
      city: req.query.city || undefined,
      state: req.query.state || undefined,
      category: req.query.category || undefined,
      provider: req.query.provider || undefined,
      jobType: req.query.jobType || undefined,
      workMode: req.query.workMode || undefined,
      fresher: req.query.fresher === "true",
      experienceYears: req.query.experienceYears === undefined ? undefined : Number(req.query.experienceYears),
      page: req.query.page === undefined ? 1 : Number(req.query.page),
      perPage: req.query.perPage === undefined ? 10 : Number(req.query.perPage),
    };
    const results = await searchJobs(filters);
    return res.status(200).json({
      success: true,
      message: "Job listings retrieved successfully.",
      data: results,
    });
  } catch (error) {
    return next(error);
  }
}

async function getJobCatalog(req, res, next) {
  try {
    const catalog = await getCatalog();
    return res.status(200).json({
      success: true,
      message: "Job filters retrieved successfully.",
      data: { catalog },
    });
  } catch (error) {
    return next(error);
  }
}

async function getDiscoveredJob(req, res, next) {
  try {
    const job = await getJobById(req.params.id, req.query.provider);
    return res.status(200).json({
      success: true,
      message: "Job listing retrieved successfully.",
      data: { job },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getDiscoveredJob,
  getJobCatalog,
  jobIdRules,
  jobProviderLimiter,
  searchDiscoveredJobs,
  searchRules,
};
