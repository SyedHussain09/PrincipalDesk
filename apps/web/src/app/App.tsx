import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router";
import { LoadingScreen } from "../components/LoadingScreen";
import { ProtectedRoute } from "../components/ProtectedRoute";
import { AccessBoundary } from "../components/AccessBoundary";
import { AppShell } from "../components/shell/AppShell";
import { LandingPage } from "../pages/public/LandingPage";
import { LoginPage } from "../pages/public/LoginPage";
import { PublicDocumentPage } from "../pages/public/PublicDocumentPage";
import { InstallPage } from "../pages/public/InstallPage";
import { ContactPage } from "../pages/public/ContactPage";
import { FloatingWhatsApp } from "../components/FloatingWhatsApp";

const TodayPage = lazy(() => import("../pages/app/TodayPage"));
const PeoplePage = lazy(() => import("../pages/app/PeoplePage"));
const OperationsPage = lazy(() => import("../pages/app/OperationsPage"));
const PlatformPage = lazy(() => import("../pages/app/PlatformPage"));
const SecurityPage = lazy(() => import("../pages/app/SecurityPage"));

const moduleRoutes = [
  ["/app/attendance", "attendance"],
  ["/app/attendance/live", "attendance"],
  ["/app/exceptions", "exceptions"],
  ["/app/exceptions/:id", "exceptions"],
  ["/app/leave", "exceptions"],
  ["/app/leave/:id", "exceptions"],
  ["/app/calendar", "calendar"],
  ["/app/payroll", "payroll"],
  ["/app/payroll/:period", "payroll"],
  ["/app/reports", "governance"],
  ["/app/audit", "governance"],
  ["/app/settings", "administration"],
  ["/me/today", "governance"],
  ["/me/history", "governance"],
  ["/me/requests", "exceptions"],
  ["/me/leave", "exceptions"],
  ["/me/payslips", "governance"],
  ["/me/profile", "governance"]
] as const;

const platformRoutes = [
  "/platform/tenants",
  "/platform/tenants/:tenantId",
  "/platform/plans",
  "/platform/subscriptions",
  "/platform/support",
  "/platform/health"
] as const;

export function App() {
  return (
    <>
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<LoginPage recovery />} />
          <Route path="/accept-invite" element={<LoginPage invite />} />
          <Route path="/install" element={<InstallPage />} />
          <Route path="/security" element={<PublicDocumentPage kind="security" />} />
          <Route path="/privacy" element={<PublicDocumentPage kind="privacy" />} />
          <Route path="/terms" element={<PublicDocumentPage kind="terms" />} />
          <Route element={<ProtectedRoute />}>
            <Route
              element={
                <AccessBoundary>
                  <AppShell />
                </AccessBoundary>
              }
            >
              <Route path="/app/today" element={<TodayPage />} />
              <Route path="/app/people" element={<PeoplePage />} />
              <Route path="/app/people/:staffId" element={<PeoplePage />} />
              <Route
                path="/app/attendance/imports"
                element={<Navigate replace to="/app/attendance" />}
              />
              <Route
                path="/app/attendance/kiosk"
                element={<Navigate replace to="/app/attendance" />}
              />
              <Route
                path="/app/attendance/history"
                element={<Navigate replace to="/app/attendance" />}
              />
              <Route
                path="/app/settings/notifications"
                element={<Navigate replace to="/app/settings" />}
              />
              <Route
                path="/app/settings/branches"
                element={<Navigate replace to="/app/settings" />}
              />
              <Route path="/app/settings/roles" element={<Navigate replace to="/app/settings" />} />
              <Route
                path="/app/settings/billing"
                element={<Navigate replace to="/app/settings" />}
              />
              <Route
                path="/app/settings/shifts"
                element={<Navigate replace to="/app/calendar" />}
              />
              <Route
                path="/app/settings/policies"
                element={<Navigate replace to="/app/calendar" />}
              />
              <Route path="/me/security" element={<SecurityPage />} />
              {moduleRoutes.map(([path, module]) => (
                <Route key={path} path={path} element={<OperationsPage module={module} />} />
              ))}
              {platformRoutes.map((path) => (
                <Route key={path} path={path} element={<PlatformPage />} />
              ))}
            </Route>
          </Route>
          <Route path="*" element={<Navigate replace to="/" />} />
        </Routes>
      </Suspense>
      <FloatingWhatsApp />
    </>
  );
}
