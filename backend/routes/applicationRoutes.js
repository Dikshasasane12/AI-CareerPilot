const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validationMiddleware");
const {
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
} = require("../controllers/applicationController");

const router = express.Router();

router.use(protect);
router.post("/from-job", trackFromJobRules, validateRequest, trackFromJob);
router.post("/", applicationRules, validateRequest, createApplication);
router.get("/", getApplications);
router.get("/:id", applicationIdRules, validateRequest, getApplication);
router.put("/:id", applicationIdRules, applicationUpdateRules, validateRequest, updateApplication);
router.patch("/:id", applicationIdRules, applicationUpdateRules, validateRequest, updateApplication);
router.delete("/:id", applicationIdRules, validateRequest, deleteApplication);

module.exports = router;