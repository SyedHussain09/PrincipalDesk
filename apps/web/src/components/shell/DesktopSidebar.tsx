import {
  CalendarDays,
  ClipboardCheck,
  Clock3,
  FileBarChart,
  Landmark,
  PanelsTopLeft,
  Settings2,
  ShieldAlert,
  UsersRound
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { NavLink } from "react-router";
import { useTranslation } from "react-i18next";
import { productConfig } from "@nizamhq/config";
import { BrandMark } from "../BrandMark";
import { useAuth } from "../../app/providers/AuthProvider";
import { useWorkspace } from "../../app/providers/WorkspaceProvider";

type NavigationItem = {
  to: string;
  key: string;
  icon: LucideIcon;
  capability: string;
};

const links: NavigationItem[] = [
  { to: "/app/today", key: "today", icon: Clock3, capability: "attendance.read" },
  {
    to: "/app/attendance",
    key: "attendance",
    icon: ClipboardCheck,
    capability: "attendance.read"
  },
  {
    to: "/app/exceptions",
    key: "exceptionsLeave",
    icon: ShieldAlert,
    capability: "attendance.read"
  },
  { to: "/app/calendar", key: "calendar", icon: CalendarDays, capability: "policy.manage" },
  { to: "/app/people", key: "people", icon: UsersRound, capability: "staff.read" },
  { to: "/app/payroll", key: "payroll", icon: Landmark, capability: "payroll.read" },
  { to: "/app/reports", key: "reports", icon: FileBarChart, capability: "reports.export" },
  {
    to: "/app/settings",
    key: "settings",
    icon: Settings2,
    capability: "tenant.settings.manage"
  }
];

export function DesktopSidebar() {
  const { t } = useTranslation();
  const { context } = useAuth();
  const { hasCapability } = useWorkspace();
  const hasTenantWorkspace = (context?.memberships.length ?? 0) > 0;
  const brandDestination =
    context?.isPlatformAdmin && !hasTenantWorkspace ? "/platform/tenants" : "/app/today";
  return (
    <aside className="desktop-sidebar">
      <NavLink className="sidebar-brand" to={brandDestination} aria-label={productConfig.name}>
        <BrandMark />
        <span>
          <strong>{productConfig.name}</strong>
          <small>Principal command desk</small>
        </span>
      </NavLink>
      <nav aria-label="Primary">
        {hasTenantWorkspace
          ? links
              .filter((link) => hasCapability(link.capability))
              .map(({ to, key, icon: Icon }) => (
                <NavLink
                  className={({ isActive }) => `sidebar-link${isActive ? " is-active" : ""}`}
                  key={to}
                  to={to}
                >
                  <Icon size={19} aria-hidden="true" />
                  <span>{t(`navigation.${key}`)}</span>
                </NavLink>
              ))
          : null}
        {context?.isPlatformAdmin ? (
          <NavLink
            className={({ isActive }) => `sidebar-link${isActive ? " is-active" : ""}`}
            to="/platform/tenants"
          >
            <PanelsTopLeft size={19} aria-hidden="true" />
            <span>Platform</span>
          </NavLink>
        ) : null}
      </nav>
      <div className="sidebar-trust">
        <span className="sidebar-trust__line" />
        <p>Fast, explainable operations protected by role and branch.</p>
      </div>
    </aside>
  );
}
