const jwt = require("jsonwebtoken");
const { jwtSecret } = require("../config/env");

function generateToken(userId) {
  if (!jwtSecret) {
    const error = new Error("JWT_SECRET is not configured.");
    error.statusCode = 503;
    error.code = "JWT_SECRET_MISSING";
    throw error;
  }

  return jwt.sign({ sub: String(userId) }, jwtSecret, {
    expiresIn: "7d",
    issuer: "ai-careerpilot",
  });
}

module.exports = generateToken;