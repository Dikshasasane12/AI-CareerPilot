const express = require("express");
const rateLimit = require("express-rate-limit");
const { protect } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validationMiddleware");
const {
  changePassword,
  changePasswordRules,
  updateProfile,
  updateProfileRules,
} = require("../controllers/userController");

const router = express.Router();

const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many password requests. Try again later.",
    errors: [],
  },
});

router.use(protect);
router.put("/profile", updateProfileRules, validateRequest, updateProfile);
router.patch("/profile", updateProfileRules, validateRequest, updateProfile);
router.put("/change-password", passwordLimiter, changePasswordRules, validateRequest, changePassword);

module.exports = router;
