const app = require("./app");
const { connectDB } = require("./config/db");
const { mongoUri, nodeEnv, port } = require("./config/env");

async function startServer() {
  if (mongoUri) {
    await connectDB(mongoUri);
  } else if (nodeEnv === "production") {
    throw new Error("MONGODB_URI is required in production.");
  } else {
    console.warn("MONGODB_URI is not set; starting in development health-only mode.");
  }

  return app.listen(port, () => {
    console.log(`AI CareerPilot API listening on port ${port}.`);
  });
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error(`Backend startup failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { startServer };