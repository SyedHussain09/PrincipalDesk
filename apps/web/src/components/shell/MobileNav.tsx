import { Clock3, ClipboardCheck, Ellipsis, Landmark, UsersRound } from "lucide-react";
import { NavLink } from "react-router";
import { useTranslation } from "react-i18next";

const links = [
  { to: "/app/today", key: "today", icon: Clock3 },
  { to: "/app/attendance", key: "attendance", icon: ClipboardCheck },
  { to: "/app/payroll", key: "payroll", icon: Landmark },
  { to: "/app/people", key: "people", icon: UsersRound },
  { to: "/app/settings", key: "more", icon: Ellipsis }
] as const;

export function MobileNav() {
  const { t } = useTranslation();
  return (
    <nav className="mobile-nav" aria-label="Primary">
      {links.map(({ to, key, icon: Icon }) => (
        <NavLink
          className={({ isActive }) => `mobile-nav__link${isActive ? " is-active" : ""}`}
          key={to}
          to={to}
        >
          <Icon size={20} aria-hidden="true" />
          <span>{t(`navigation.${key}`)}</span>
        </NavLink>
      ))}
    </nav>
  );
}
