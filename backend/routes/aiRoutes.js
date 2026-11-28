const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { aiLimiter, testConnection } = require("../controllers/aiController");

const router = express.Router();

router.post("/test", protect, aiLimiter, testConnection);

module.exports = router;
