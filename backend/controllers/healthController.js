const { getDatabaseStatus } = require("../config/db");

function getHealth(req, res) {
  res.status(200).json({
    success: true,
    message: "Backend is running.",
    data: {
      status: "ok",
      database: { status: getDatabaseStatus() },
    },
  });
}

module.exports = { getHealth };
