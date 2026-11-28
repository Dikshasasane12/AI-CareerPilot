function notFound(req, res) {
  return res.status(404).json({
    success: false,
    message: "API route not found.",
    errors: [],
  });
}

function redactDiagnosticValue(value) {
  return String(value || "")
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, "[REDACTED_MONGODB_URI]")
    .replace(/\bBearer\s+[^\s"'<>]+/gi, "Bearer [REDACTED]")
    .replace(/\b(?:authorization|password|passwd|pwd|secret|token|api[_-]?key|key)(\s*[:=]\s*)["']?[^\s,;"']+/gi, "[REDACTED]$1")
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[REDACTED_API_KEY]")
    .replace(/\bgsk_[A-Za-z0-9_-]{20,}\b/g, "[REDACTED_API_KEY]")
    .replace(/\b[a-z0-9_-]+\.[a-z0-9_-]+\.[a-z0-9_-]+\b/gi, "[REDACTED_JWT]");
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  if (error && error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "Duplicate value. An account with this value already exists.",
      errors: [{ field: Object.keys(error.keyPattern || {})[0] || "field", message: "Value already exists." }],
    });
  }

  if (error?.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      message: "Validation failed.",
      errors: Object.values(error.errors || {}).map((item) => ({
        field: item.path,
        message: item.message,
      })),
    });
  }

  const statusCode = error.statusCode || error.status || 500;
  if (statusCode >= 500) {
    console.error("API request error", {
      name: redactDiagnosticValue(error.name || "Error"),
      message: redactDiagnosticValue(error.message || "An unexpected server error occurred."),
      stack: redactDiagnosticValue(error.stack || ""),
      method: req.method,
      path: redactDiagnosticValue(req.path),
    });
  }

  const message =
    process.env.NODE_ENV === "production" && statusCode >= 500 && error.expose !== true
      ? "An unexpected server error occurred."
      : error.message || "An unexpected server error occurred.";

  return res.status(statusCode).json({
    success: false,
    message,
    errors: error.errors ? [{ field: "request", message: error.errors }] : [],
  });
}

module.exports = { errorHandler, notFound };