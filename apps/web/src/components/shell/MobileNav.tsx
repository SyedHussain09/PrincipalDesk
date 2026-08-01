import {
  Clock3,
  ClipboardCheck,
  Ellipsis,
  Landmark,
  PanelsTopLeft,
  UsersRound
} from "lucide-react";
import { NavLink } from "react-router";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../app/providers/AuthProvider";

const links = [
  { to: "/app/today", key: "today", icon: Clock3 },
  { to: "/app/attendance", key: "attendance", icon: ClipboardCheck },
  { to: "/app/payroll", key: "payroll", icon: Landmark },
  { to: "/app/people", key: "people", icon: UsersRound },
  { to: "/app/settings", key: "more", icon: Ellipsis }
] as const;

export function MobileNav() {
  const { t } = useTranslation();
  const { context } = useAuth();
  const hasTenantWorkspace = (context?.memberships.length ?? 0) > 0;
  const visibleLinks = context?.isPlatformAdmin
    ? hasTenantWorkspace
      ? [...links.slice(0, 4), { to: "/platform/tenants", key: "platform", icon: PanelsTopLeft }]
      : [{ to: "/platform/tenants", key: "platform", icon: PanelsTopLeft }]
    : links;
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
