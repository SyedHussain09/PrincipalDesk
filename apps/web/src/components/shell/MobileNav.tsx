import {
  Clock3,
  ClipboardCheck,
  Landmark,
  PanelsTopLeft,
  ShieldAlert,
  UsersRound
} from "lucide-react";
import { NavLink } from "react-router";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../app/providers/AuthProvider";
import { useWorkspace } from "../../app/providers/WorkspaceProvider";

const links = [
  { to: "/app/today", key: "today", icon: Clock3, capability: "attendance.read" },
  {
    to: "/app/attendance",
    key: "attendance",
    icon: ClipboardCheck,
    capability: "attendance.read"
  },
  { to: "/app/people", key: "people", icon: UsersRound, capability: "staff.read" },
  {
    to: "/app/exceptions",
    key: "exceptionsLeave",
    icon: ShieldAlert,
    capability: "attendance.read"
  },
  { to: "/app/payroll", key: "payroll", icon: Landmark, capability: "payroll.read" }
] as const;

export function MobileNav() {
  const { t } = useTranslation();
  const { context } = useAuth();
  const { hasCapability } = useWorkspace();
  const hasTenantWorkspace = (context?.memberships.length ?? 0) > 0;
  const tenantLinks = links.filter((link) => hasCapability(link.capability));
  const visibleLinks = context?.isPlatformAdmin
    ? hasTenantWorkspace
      ? tenantLinks
      : [{ to: "/platform/tenants", key: "platform", icon: PanelsTopLeft }]
    : tenantLinks;
  return (
    <nav className="mobile-nav" aria-label="Primary">
      {visibleLinks.map(({ to, key, icon: Icon }) => (
        <NavLink
          className={({ isActive }) => `mobile-nav__link${isActive ? " is-active" : ""}`}
          key={to}
          to={to}
        >
          <Icon size={20} aria-hidden="true" />
          <span>{key === "platform" ? "Platform" : t(`navigation.${key}`)}</span>
        </NavLink>
      ))}
    </nav>
  );
}
