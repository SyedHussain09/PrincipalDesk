import { Outlet } from "react-router";
import { ReleaseUpdateNotice } from "../ReleaseUpdateNotice";
import { useOfflineAttendanceSync } from "../../features/attendance/useOfflineAttendanceSync";
import { DesktopSidebar } from "./DesktopSidebar";
import { MobileNav } from "./MobileNav";
import { TopBar } from "./TopBar";

export function AppShell() {
  const connectionState = useOfflineAttendanceSync();

  return (
    <div className="app-frame">
      <DesktopSidebar />
      <div className="app-stage">
        <TopBar connectionState={connectionState} />
        <ReleaseUpdateNotice />
        <Outlet />
      </div>
      <MobileNav />
    </div>
  );
}
