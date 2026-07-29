import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "../app/providers/AuthProvider";
import { LoadingScreen } from "./LoadingScreen";

export function ProtectedRoute() {
  const { state } = useAuth();
  const location = useLocation();
  if (state === "loading") return <LoadingScreen />;
  if (state !== "authenticated") {
    return <Navigate replace to="/login" state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}
