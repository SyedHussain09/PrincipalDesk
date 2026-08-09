import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  Building2,
  Check,
  ChevronDown,
  Languages,
  LogOut,
  Settings2,
  ShieldCheck,
  UserRound
} from "lucide-react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { StatusBadge } from "@nizamhq/ui";
import { changeLocale } from "@nizamhq/localization";
import type { ProductLocale } from "@nizamhq/config";
import { fetchUnreadNotifications, type InboxNotification } from "@nizamhq/data";
import { useAuth } from "../../app/providers/AuthProvider";
import { useWorkspace } from "../../app/providers/WorkspaceProvider";
import { BrandMark } from "../BrandMark";

export function TopBar() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { context, signOut, pilotMode, supabase } = useAuth();
  const { branches, branchId, hasCapability, setBranchId, tenantName, tenantId } = useWorkspace();
  const branchName =
    context?.isPlatformAdmin && !tenantId
      ? "Platform overview"
      : (branches.find((branch) => branch.id === branchId)?.name ?? t("common.allBranches"));
  const currentLocale = i18n.language as ProductLocale;
  const pilotNotifications: InboxNotification[] = pilotMode
    ? [
        {
          id: "pilot-1",
          title: "Missing check-in needs review",
          body: "Payroll-impacting attendance case",
          action_url: "/app/exceptions",
          created_at: new Date().toISOString()
        },
        {
          id: "pilot-2",
          title: "Leave begins today",
          body: "Management decision requested",
          action_url: "/app/leave",
          created_at: new Date().toISOString()
        },
        {
          id: "pilot-3",
          title: "Payroll proposal ready",
          body: "One proposed adjustment needs a decision",
          action_url: "/app/payroll",
          created_at: new Date().toISOString()
        }
      ]
    : [];
  const notificationsQuery = useQuery({
    queryKey: ["notifications", tenantId],
    enabled: Boolean(!pilotMode && supabase && tenantId),
    queryFn: () => {
      if (!supabase || !tenantId) return Promise.resolve([]);
      return fetchUnreadNotifications(supabase, tenantId);
    }
  });
  const notifications = pilotMode ? pilotNotifications : (notificationsQuery.data ?? []);

  return (
    <header className="top-bar">
      <div className="top-bar__context">
        <BrandMark className="mobile-brand-mark" />
        <div>
          <small>{tenantName ?? (context?.isPlatformAdmin ? "PrincipalDesk" : "Workspace")}</small>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger
              className="branch-trigger"
              aria-label="Change branch"
              disabled={branches.length === 0}
            >
              {branchName}
              <ChevronDown size={14} aria-hidden="true" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className="menu-content" align="start" sideOffset={8}>
                {branches.map((branch) => (
                  <DropdownMenu.Item
                    className="menu-item"
                    key={branch.id}
                    onSelect={() => setBranchId(branch.id)}
                  >
                    <span>{branch.name}</span>
                    {branch.id === branchId ? <Check size={15} aria-hidden="true" /> : null}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>

      <div className="top-bar__actions">
        <StatusBadge tone={pilotMode ? "neutral" : "positive"} dot>
          {pilotMode ? "Local pilot" : t("common.live")}
        </StatusBadge>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger
            className="icon-button notification-button"
            aria-label="Notifications"
          >
            <Bell size={18} aria-hidden="true" />
            {notifications.length > 0 ? (
              <span
                aria-label={`${notifications.length} unread notifications`}
                className="notification-dot"
              >
                {Math.min(9, notifications.length)}
              </span>
            ) : null}
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              className="menu-content notification-menu"
              align="end"
              sideOffset={8}
            >
              <strong className="menu-heading">Notifications</strong>
              {notifications.length === 0 ? (
                <p className="menu-empty">No unread notifications.</p>
              ) : (
                notifications.map((notification) => (
                  <DropdownMenu.Item
                    className="menu-item notification-item"
                    key={notification.id}
                    onSelect={() => navigate(notification.action_url ?? "/app/today")}
                  >
                    <span>
                      <strong>{notification.title}</strong>
                      <small>{notification.body}</small>
                    </span>
                    <ChevronDown size={14} aria-hidden="true" />
                  </DropdownMenu.Item>
                ))
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger className="icon-button" aria-label="Language">
            <Languages size={18} aria-hidden="true" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className="menu-content" align="end" sideOffset={8}>
              {(["en", "ur"] as const).map((locale) => (
                <DropdownMenu.Item
                  className="menu-item"
                  key={locale}
                  onSelect={() => void changeLocale(locale)}
                >
                  <span>{locale === "en" ? "English" : "اردو"}</span>
                  {locale === currentLocale ? <Check size={15} aria-hidden="true" /> : null}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger className="profile-trigger" aria-label="Profile menu">
            <span className="profile-trigger__avatar" aria-hidden="true">
              {context?.fullName[0]}
            </span>
            <span className="profile-trigger__copy">
              <strong>{context?.fullName}</strong>
              <small>{context?.memberships[0]?.roleNames[0]?.replaceAll("_", " ")}</small>
            </span>
            <ChevronDown size={14} aria-hidden="true" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className="menu-content" align="end" sideOffset={8}>
              <DropdownMenu.Item className="menu-item" onSelect={() => navigate("/me/profile")}>
                <UserRound size={16} aria-hidden="true" />
                Profile
              </DropdownMenu.Item>
              <DropdownMenu.Item className="menu-item" onSelect={() => navigate("/me/security")}>
                <ShieldCheck size={16} aria-hidden="true" />
                Account security
              </DropdownMenu.Item>
              {hasCapability("tenant.settings.manage") ? (
                <DropdownMenu.Item className="menu-item" onSelect={() => navigate("/app/settings")}>
                  <Settings2 size={16} aria-hidden="true" />
                  Workspace settings
                </DropdownMenu.Item>
              ) : null}
              {context?.isPlatformAdmin ? (
                <DropdownMenu.Item
                  className="menu-item"
                  onSelect={() => navigate("/platform/tenants")}
                >
                  <Building2 size={16} aria-hidden="true" />
                  Platform control
                </DropdownMenu.Item>
              ) : null}
              <DropdownMenu.Separator className="menu-separator" />
              <DropdownMenu.Item
                className="menu-item menu-item--danger"
                onSelect={() => void signOut()}
              >
                <LogOut size={16} aria-hidden="true" />
                {t("navigation.signOut")}
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </header>
  );
}
