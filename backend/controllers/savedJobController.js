const { body, param } = require("express-validator");
const SavedJob = require("../models/SavedJob");
const { getJobById, toSavedJobRecord } = require("../services/jobDiscoveryService");

const saveJobRules = [
  body("provider").equals("jobsforce-india").withMessage("Unsupported job provider."),
  body("jobId").matches(/^[a-z0-9][a-z0-9-]{0,199}$/i).withMessage("Invalid external job ID."),
];

const savedJobIdRules = [
  param("id").isMongoId().withMessage("Invalid saved job ID."),
];

async function saveJob(req, res, next) {
  try {
    const job = await getJobById(req.body.jobId);
    const filter = {
      user: req.user._id,
      provider: job.provider,
      externalJobId: job.id,
    };
    const existing = await SavedJob.findOne(filter);
    if (existing) {
      return res.status(200).json({
        success: true,
        message: "This job is already in your saved jobs.",
        data: { savedJob: existing, alreadySaved: true },
      });
    }

    try {
      const savedJob = await SavedJob.create({
        user: req.user._id,
        ...toSavedJobRecord(job),
      });
      return res.status(201).json({
        success: true,
        message: "Job saved.",
        data: { savedJob, alreadySaved: false },
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      const savedJob = await SavedJob.findOne(filter);
      return res.status(200).json({
        success: true,
        message: "This job is already in your saved jobs.",
        data: { savedJob, alreadySaved: true },
      });
    }
  } catch (error) {
    return next(error);
  }
}

async function getSavedJobs(req, res, next) {
  try {
    const savedJobs = await SavedJob.find({ user: req.user._id }).sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      message: "Saved jobs retrieved successfully.",
      data: { savedJobs },
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteSavedJob(req, res, next) {
  try {
    const deleted = await SavedJob.findOneAndDelete({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Saved job not found.",
        errors: [],
      });
    }
    return res.status(200).json({
      success: true,
      message: "Saved job removed.",
      data: { deletedId: deleted._id },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  deleteSavedJob,
  getSavedJobs,
  saveJob,
  saveJobRules,
  savedJobIdRules,
};
