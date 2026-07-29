import type { ReactNode } from "react";
import { LockKeyhole } from "lucide-react";
import { Link, useLocation } from "react-router";
import { Button } from "@nizamhq/ui";
import { useAuth } from "../app/providers/AuthProvider";
import { useWorkspace } from "../app/providers/WorkspaceProvider";

function requiredCapability(pathname: string): string | null {
  if (pathname.startsWith("/me/")) return null;
  if (pathname.startsWith("/app/people")) return "staff.read";
  if (pathname.startsWith("/app/attendance")) return "attendance.read";
  if (pathname.startsWith("/app/exceptions")) return "attendance.read";
  if (pathname.startsWith("/app/leave")) return "leave.review";
  if (
    pathname === "/app/calendar" ||
    pathname.includes("/settings/shifts") ||
    pathname.includes("/settings/policies")
  )
    return "policy.manage";
  if (pathname.startsWith("/app/payroll")) return "payroll.read";
  if (pathname.startsWith("/app/reports")) return "reports.export";
  if (pathname.startsWith("/app/audit")) return "audit.read";
  if (pathname.startsWith("/app/settings")) return "tenant.settings.manage";
  if (pathname === "/app/today") return "attendance.read";
  return null;
}

export function AccessBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { context } = useAuth();
  const { hasCapability } = useWorkspace();
  const platformDenied = pathname.startsWith("/platform/") && !context?.isPlatformAdmin;
  const capability = requiredCapability(pathname);
  const capabilityDenied = capability !== null && !hasCapability(capability);

  if (!platformDenied && !capabilityDenied) return children;
  return (
    <main className="access-denied">
      <span className="icon-frame icon-frame--danger">
        <LockKeyhole size={20} />
      </span>
      <span className="eyebrow">Access controlled</span>
      <h1>This workspace is outside your current role.</h1>
      <p>
        Navigation visibility is only a convenience. The route and its source data are independently
        protected by membership, capability checks, and row-level security.
      </p>
      <Button asChild>
        <Link to={pathname.startsWith("/platform/") ? "/app/today" : "/me/today"}>
          Return to my workspace
        </Link>
      </Button>
    </main>
  );
}
