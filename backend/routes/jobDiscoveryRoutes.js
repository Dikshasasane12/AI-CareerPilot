const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validationMiddleware");
const {
  getDiscoveredJob,
  getJobCatalog,
  jobIdRules,
  jobProviderLimiter,
  searchDiscoveredJobs,
  searchRules,
} = require("../controllers/jobDiscoveryController");
const {
  deleteSavedJob,
  getSavedJobs,
  saveJob,
  saveJobRules,
  savedJobIdRules,
} = require("../controllers/savedJobController");

const router = express.Router();

router.use(protect, jobProviderLimiter);
router.get("/", searchRules, validateRequest, searchDiscoveredJobs);
router.get("/catalog", getJobCatalog);
router.get("/saved", getSavedJobs);
router.post("/saved", saveJobRules, validateRequest, saveJob);
router.delete("/saved/:id", savedJobIdRules, validateRequest, deleteSavedJob);
router.get("/:id", jobIdRules, validateRequest, getDiscoveredJob);

module.exports = router;
