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

type NavigationItem = {
  to: string;
  key: string;
  icon: LucideIcon;
};

const links: NavigationItem[] = [
  { to: "/app/today", key: "today", icon: Clock3 },
  { to: "/app/attendance", key: "attendance", icon: ClipboardCheck },
  { to: "/app/exceptions", key: "exceptionsLeave", icon: ShieldAlert },
  { to: "/app/calendar", key: "calendar", icon: CalendarDays },
  { to: "/app/people", key: "people", icon: UsersRound },
  { to: "/app/payroll", key: "payroll", icon: Landmark },
  { to: "/app/reports", key: "reports", icon: FileBarChart },
  { to: "/app/settings", key: "settings", icon: Settings2 }
];

export function DesktopSidebar() {
  const { t } = useTranslation();
  const { context } = useAuth();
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
          ? links.map(({ to, key, icon: Icon }) => (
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
