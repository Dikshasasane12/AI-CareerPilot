const { body, param, query } = require("express-validator");
const JobApplication = require("../models/JobApplication");
const { getJobById } = require("../services/jobDiscoveryService");

const allowedStatuses = ["Applied", "Screening", "Interview", "Offer", "Rejected"];
const allowedJobTypes = ["Full-time", "Part-time", "Contract", "Internship", "Temporary", "Remote", "Hybrid", "On-site"];

const applicationRules = [
  body("companyName").trim().isLength({ min: 1, max: 150 }).withMessage("Company name must contain 1 to 150 characters."),
  body("jobTitle").trim().isLength({ min: 1, max: 150 }).withMessage("Job title must contain 1 to 150 characters."),
  body("jobDescription").optional({ values: "falsy" }).trim().isLength({ max: 50000 }).withMessage("Job description cannot exceed 50000 characters."),
  body("jobLocation").optional({ values: "falsy" }).trim().isLength({ max: 150 }).withMessage("Job location cannot exceed 150 characters."),
  body("jobType").optional({ values: "falsy" }).isIn(allowedJobTypes).withMessage("Invalid job type."),
  body("applicationDate").isISO8601({ strict: true }).withMessage("Application date must be a valid ISO date."),
  body("status").optional({ values: "falsy" }).isIn(allowedStatuses).withMessage("Invalid application status."),
  body("jobUrl").optional({ values: "falsy" }).isURL({ require_protocol: true }).withMessage("Job URL must be a valid absolute URL."),
  body("salary").optional({ values: "falsy" }).trim().isLength({ max: 100 }).withMessage("Salary cannot exceed 100 characters."),
  body("notes").optional({ values: "falsy" }).trim().isLength({ max: 5000 }).withMessage("Notes cannot exceed 5000 characters."),
  body("interviewDate").optional({ values: "falsy" }).isISO8601({ strict: true }).withMessage("Interview date must be a valid ISO date."),
];

const applicationUpdateRules = [
  body("companyName").optional().trim().isLength({ min: 1, max: 150 }).withMessage("Company name must contain 1 to 150 characters."),
  body("jobTitle").optional().trim().isLength({ min: 1, max: 150 }).withMessage("Job title must contain 1 to 150 characters."),
  body("jobDescription").optional({ values: "falsy" }).trim().isLength({ max: 50000 }).withMessage("Job description cannot exceed 50000 characters."),
  body("jobLocation").optional({ values: "falsy" }).trim().isLength({ max: 150 }).withMessage("Job location cannot exceed 150 characters."),
  body("jobType").optional({ values: "falsy" }).isIn(allowedJobTypes).withMessage("Invalid job type."),
  body("applicationDate").optional({ values: "falsy" }).isISO8601({ strict: true }).withMessage("Application date must be a valid ISO date."),
  body("status").optional({ values: "falsy" }).isIn(allowedStatuses).withMessage("Invalid application status."),
  body("jobUrl").optional({ values: "falsy" }).isURL({ require_protocol: true }).withMessage("Job URL must be a valid absolute URL."),
  body("salary").optional({ values: "falsy" }).trim().isLength({ max: 100 }).withMessage("Salary cannot exceed 100 characters."),
  body("notes").optional({ values: "falsy" }).trim().isLength({ max: 5000 }).withMessage("Notes cannot exceed 5000 characters."),
  body("interviewDate").optional({ values: "falsy" }).isISO8601({ strict: true }).withMessage("Interview date must be a valid ISO date."),
];

const applicationIdRules = [param("id").isMongoId().withMessage("Invalid job application ID.")];
const trackFromJobRules = [
  body("provider").equals("jobsforce-india").withMessage("Unsupported job provider."),
  body("jobId").matches(/^[a-z0-9][a-z0-9-]{0,199}$/i).withMessage("Invalid external job ID."),
  body("confirmedApplied").isBoolean().toBoolean().custom((value) => value === true)
    .withMessage("Confirm that you submitted the application on the external site before tracking it as Applied."),
];

function normalizeApplicationBody(body) {
  return {
    companyName: body.companyName.trim(),
    jobTitle: body.jobTitle.trim(),
    jobDescription: (body.jobDescription || "").trim(),
    jobLocation: (body.jobLocation || "").trim(),
    jobType: body.jobType || "Full-time",
    applicationDate: new Date(body.applicationDate),
    status: body.status || "Applied",
    jobUrl: (body.jobUrl || "").trim(),
    salary: (body.salary || "").trim(),
    notes: (body.notes || "").trim(),
    interviewDate: body.interviewDate ? new Date(body.interviewDate) : null,
  };
}

async function createApplication(req, res, next) {
  try {
    const application = await JobApplication.create({
      user: req.user._id,
      ...normalizeApplicationBody(req.body),
    });
    return res.status(201).json({
      success: true,
      message: "Job application created successfully.",
      data: { application },
    });
  } catch (error) {
    return next(error);
  }
}

async function trackFromJob(req, res, next) {
  if (req.body.confirmedApplied !== true) {
    return res.status(400).json({
      success: false,
      message: "Confirm that you submitted the application on the external site before tracking it as Applied.",
      errors: [],
    });
  }
  const filter = {
    user: req.user._id,
    sourceProvider: req.body.provider,
    sourceJobId: req.body.jobId,
  };
  try {
    const existing = await JobApplication.findOne(filter);
    if (existing) {
      return res.status(200).json({
        success: true,
        message: "This job is already in your application tracker.",
        data: { application: existing, alreadyTracked: true },
      });
    }

    const job = await getJobById(req.body.jobId);
    if (!job.companyName) {
      const error = new Error("This listing does not include company information and cannot be tracked.");
      error.statusCode = 422;
      error.expose = true;
      throw error;
    }
    const jobLocation = job.locationLabel || "";
    const jobType = {
      "full-time": "Full-time",
      "part-time": "Part-time",
      internship: "Internship",
      contract: "Contract",
      temporary: "Temporary",
    }[job.jobType] || "Full-time";
    const notes = [
      "Added from JobsForce India job discovery after the user confirmed an external application.",
      job.workMode ? `Work mode: ${job.workMode}.` : "",
      job.experienceLabel ? `Experience: ${job.experienceLabel}.` : "",
    ].filter(Boolean).join(" ");

    try {
      const application = await JobApplication.create({
        ...filter,
        companyName: job.companyName.slice(0, 150),
        jobTitle: job.title,
        jobDescription: job.description || job.summary || "",
        jobLocation: jobLocation.slice(0, 150),
        jobType,
        applicationDate: new Date(),
        status: "Applied",
        jobUrl: job.applyUrl,
        sourceUrl: job.sourceUrl,
        salary: job.salaryLabel || "",
        notes: notes.slice(0, 5000),
      });
      return res.status(201).json({
        success: true,
        message: "Application added to your tracker.",
        data: { application, alreadyTracked: false },
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      const application = await JobApplication.findOne(filter);
      return res.status(200).json({
        success: true,
        message: "This job is already in your application tracker.",
        data: { application, alreadyTracked: true },
      });
    }
  } catch (error) {
    return next(error);
  }
}

async function getApplications(req, res, next) {
  try {
    const status = req.query.status && String(req.query.status).trim();
    const search = req.query.search && String(req.query.search).trim();
    const sort = req.query.sort === "oldest" ? 1 : -1;
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);

    const filter = { user: req.user._id };
    if (status && status !== "All") {
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid application status filter.",
          errors: [],
        });
      }
      filter.status = status;
    }
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { companyName: { $regex: escaped, $options: "i" } },
        { jobTitle: { $regex: escaped, $options: "i" } },
      ];
    }

    const [applications, total] = await Promise.all([
      JobApplication.find(filter)
        .sort({ applicationDate: sort, createdAt: sort })
        .skip((page - 1) * limit)
        .limit(limit),
      JobApplication.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: "Job applications retrieved successfully.",
      data: {
        applications,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function getApplication(req, res, next) {
  try {
    const application = await JobApplication.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Job application not found.",
        errors: [],
      });
    }
    return res.status(200).json({
      success: true,
      message: "Job application retrieved successfully.",
      data: { application },
    });
  } catch (error) {
    return next(error);
  }
}

async function updateApplication(req, res, next) {
  try {
    const application = await JobApplication.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!application) {
      return res.status(404).json({
        success: false,
        message: "Job application not found.",
        errors: [],
      });
    }
    Object.assign(application, normalizeApplicationBody({
      companyName: req.body.companyName ?? application.companyName,
      jobTitle: req.body.jobTitle ?? application.jobTitle,
      jobDescription: req.body.jobDescription ?? application.jobDescription,
      jobLocation: req.body.jobLocation ?? application.jobLocation,
      jobType: req.body.jobType ?? application.jobType,
      applicationDate: req.body.applicationDate ?? application.applicationDate,
      status: req.body.status ?? application.status,
      jobUrl: req.body.jobUrl ?? application.jobUrl,
      salary: req.body.salary ?? application.salary,
      notes: req.body.notes ?? application.notes,
      interviewDate: req.body.interviewDate ?? application.interviewDate,
    }));
    await application.save();
    return res.status(200).json({
      success: true,
      message: "Job application updated successfully.",
      data: { application },
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteApplication(req, res, next) {
  try {
    const deleted = await JobApplication.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Job application not found.",
        errors: [],
      });
    }
    return res.status(200).json({
      success: true,
      message: "Job application deleted successfully.",
      data: { deletedId: deleted._id },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  applicationIdRules,
  applicationRules,
  applicationUpdateRules,
  createApplication,
  deleteApplication,
  getApplication,
  getApplications,
  trackFromJob,
  trackFromJobRules,
  updateApplication,
};