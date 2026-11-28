function createJobProviderError(message, statusCode) {
  const error = new Error(message);
  error.name = "JobProviderError";
  error.statusCode = statusCode;
  error.expose = true;
  error.isJobProviderError = true;
  return error;
}

function unexpectedProviderResponse() {
  return createJobProviderError("The job service returned an unexpected response.", 502);
}

module.exports = { createJobProviderError, unexpectedProviderResponse };
