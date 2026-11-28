import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Button } from "./index";
import { useAuth } from "../../context/AuthContext";

export default function ProtectedRoute() {
  const { authLoading, authError, isAuthenticated, refreshUser, token } = useAuth();
  const location = useLocation();

  if (authLoading) {
    return <div className="page-loading" role="status"><span className="loading-indicator" />Checking your session…</div>;
  }

  if (authError && token) {
    return (
      <div className="error-state" role="alert">
        <strong>Could not verify your session</strong>
        <p>{authError}</p>
        <Button variant="secondary" onClick={refreshUser}>Try again</Button>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
