import { Navigate, Outlet } from "react-router";
import { useAuth } from "../app/providers/AuthProvider";
import { LoadingScreen } from "./LoadingScreen";

export function ProtectedRoute() {
  const { state } = useAuth();
  if (state === "loading") return <LoadingScreen />;
  if (state !== "authenticated") {
    return <Navigate replace to="/login" />;
  }
  return <Outlet />;
}
