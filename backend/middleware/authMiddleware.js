const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { jwtSecret } = require("../config/env");

async function protect(req, res, next) {
  try {
    const authorization = req.headers.authorization || "";
    if (!authorization.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
        errors: [{ field: "authorization", message: "Provide a Bearer token." }],
      });
    }

    if (!jwtSecret) {
      return res.status(503).json({
        success: false,
        message: "Authentication is not configured.",
        errors: [],
      });
    }

    const token = authorization.slice(7).trim();
    let decoded;
    try {
      decoded = jwt.verify(token, jwtSecret, { issuer: "ai-careerpilot" });
    } catch (error) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired authentication token.",
        errors: [],
      });
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User for this token no longer exists.",
        errors: [],
      });
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = { protect };