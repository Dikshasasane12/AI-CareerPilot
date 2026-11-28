import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/layout/AppShell";
import ProtectedRoute from "./components/common/ProtectedRoute";
import { useAuth } from "./context/AuthContext";

const Applications = lazy(() => import("./pages/Applications"));
const CareerProgress = lazy(() => import("./pages/CareerProgress"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const InterviewCoach = lazy(() => import("./pages/InterviewCoach"));
const JobAnalyzer = lazy(() => import("./pages/JobAnalyzer"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const Settings = lazy(() => import("./pages/Settings"));
const SkillGap = lazy(() => import("./pages/SkillGap"));
const CareerRoadmap = lazy(() => import("./pages/CareerRoadmap"));
const PlacementReadiness = lazy(() => import("./pages/PlacementReadiness"));
const CareerDiscovery = lazy(() => import("./pages/CareerDiscovery"));

function PageLoading() {
  return <div className="page-loading" role="status"><span className="loading-indicator" />Opening your workspace…</div>;
}

function NotFound() {
  return (
    <div className="not-found">
      <span className="eyebrow">404 · PAGE NOT FOUND</span>
      <h1>This path is off course.</h1>
      <p>The page may have moved. Head back to your career workspace.</p>
      <a href="/">Return to overview</a>
    </div>
  );
}

export default function App() {
  const { authLoading, isAuthenticated } = useAuth();

  return (
    <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route index element={<Dashboard />} />
            <Route path="job-analyzer" element={<JobAnalyzer />} />
            <Route path="skill-gap" element={<SkillGap />} />
            <Route path="interview-coach" element={<InterviewCoach />} />
            <Route path="applications" element={<Applications />} />
            <Route path="career-progress" element={<CareerProgress />} />
            <Route path="career-roadmap" element={<CareerRoadmap />} />
            <Route path="placement-readiness" element={<PlacementReadiness />} />
            <Route path="career-discovery" element={<CareerDiscovery />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
        <Route
          path="login"
          element={authLoading ? <PageLoading /> : isAuthenticated ? <Navigate to="/" replace /> : <Login />}
        />
        <Route
          path="register"
          element={authLoading ? <PageLoading /> : isAuthenticated ? <Navigate to="/" replace /> : <Register />}
        />
      </Routes>
    </Suspense>
  );
}
