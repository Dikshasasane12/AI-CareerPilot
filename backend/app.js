const cors = require("cors");
const express = require("express");
const helmet = require("helmet");
const morgan = require("morgan");
const { clientUrl } = require("./config/env");
const healthRoutes = require("./routes/healthRoutes");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const aiRoutes = require("./routes/aiRoutes");
const jobRoutes = require("./routes/jobRoutes");
const skillRoutes = require("./routes/skillRoutes");
const interviewRoutes = require("./routes/interviewRoutes");
const applicationRoutes = require("./routes/applicationRoutes");
const jobDiscoveryRoutes = require("./routes/jobDiscoveryRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const careerRoadmapRoutes = require("./routes/careerRoadmapRoutes");
const placementRoutes = require("./routes/placementRoutes");
const careerDiscoveryRoutes = require("./routes/careerDiscoveryRoutes");
const { errorHandler, notFound } = require("./middleware/errorMiddleware");

const app = express();

app.disable("x-powered-by");
app.use(helmet());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || origin === clientUrl) return callback(null, true);
    const error = new Error("This origin is not allowed by CORS.");
    error.statusCode = 403;
    return callback(error);
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
  optionsSuccessStatus: 204,
}));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/job-analysis", jobRoutes);
app.use("/api/skill-gap", skillRoutes);
app.use("/api/interviews", interviewRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/jobs", jobDiscoveryRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/career-roadmaps", careerRoadmapRoutes);
app.use("/api/placement", placementRoutes);
app.use("/api/career-discovery", careerDiscoveryRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
