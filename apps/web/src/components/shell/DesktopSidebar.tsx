import {
  CalendarDays,
  ClipboardCheck,
  Clock3,
  FileBarChart,
  Landmark,
  Settings2,
  ShieldAlert,
  UsersRound
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { NavLink } from "react-router";
import { useTranslation } from "react-i18next";
import { productConfig } from "@nizamhq/config";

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
  return (
    <aside className="desktop-sidebar">
      <NavLink className="sidebar-brand" to="/app/today" aria-label={productConfig.name}>
        <span className="brand-mark" aria-hidden="true">
          N
        </span>
        <span>
          <strong>{productConfig.name}</strong>
          <small>Staff operations</small>
        </span>
      </NavLink>
      <nav aria-label="Primary">
        {links.map(({ to, key, icon: Icon }) => (
          <NavLink
            className={({ isActive }) => `sidebar-link${isActive ? " is-active" : ""}`}
            key={to}
            to={to}
          >
            <Icon size={19} aria-hidden="true" />
            <span>{t(`navigation.${key}`)}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-trust">
        <span className="sidebar-trust__line" />
        <p>Operational records protected by role and branch.</p>
      </div>
    </aside>
  );
}
