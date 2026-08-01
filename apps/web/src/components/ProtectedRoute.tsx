import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "../app/providers/AuthProvider";
import { LoadingScreen } from "./LoadingScreen";

export function ProtectedRoute() {
  const { state } = useAuth();
  const location = useLocation();
  if (state === "loading") return <LoadingScreen />;
  if (state === "mfa_enrollment_required") {
    return <Navigate replace to="/mfa/enroll" state={{ from: location.pathname }} />;
  }
  if (state === "mfa_required") {
    return <Navigate replace to="/mfa" state={{ from: location.pathname }} />;
  }
  if (state !== "authenticated") {
    return <Navigate replace to="/login" state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}
