const express = require("express");
const rateLimit = require("express-rate-limit");
const { protect } = require("../middleware/authMiddleware");
const { validateRequest } = require("../middleware/validationMiddleware");
const {
  getMe,
  login,
  loginRules,
  logout,
  register,
  registerRules,
} = require("../controllers/authController");

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication requests. Try again later.",
    errors: [],
  },
});

router.post("/register", authLimiter, registerRules, validateRequest, register);
router.post("/login", authLimiter, loginRules, validateRequest, login);
router.post("/logout", protect, logout);
router.get("/me", protect, getMe);

module.exports = router;