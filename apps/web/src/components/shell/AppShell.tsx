import { Outlet } from "react-router";
import { DesktopSidebar } from "./DesktopSidebar";
import { MobileNav } from "./MobileNav";
import { TopBar } from "./TopBar";

export function AppShell() {
  return (
    <div className="app-frame">
      <DesktopSidebar />
      <div className="app-stage">
        <TopBar />
        <Outlet />
      </div>
      <MobileNav />
    </div>
  );
}
