import { ErrorState } from "../../components/ErrorState";
import { LoadingScreen } from "../../components/LoadingScreen";
import { AttentionCard } from "../../features/today/AttentionCard";
import { AttentionPanel } from "../../features/today/AttentionPanel";
import { PayrollReadinessCard } from "../../features/today/PayrollReadinessCard";
import { PrincipalCommandDeck } from "../../features/today/PrincipalCommandDeck";
import { StaffStatusList } from "../../features/today/StaffStatusList";
import { SummaryStrip } from "../../features/today/SummaryStrip";
import { TodayHeader } from "../../features/today/TodayHeader";
import { useTodayWorkspace } from "../../features/today/useTodayWorkspace";
import { useAuth } from "../../app/providers/AuthProvider";
import { useWorkspace } from "../../app/providers/WorkspaceProvider";

export default function TodayPage() {
  const today = useTodayWorkspace();
  const { context, pilotMode } = useAuth();
  const { hasCapability } = useWorkspace();
  if (today.isLoading) return <LoadingScreen />;
  if (today.isError || !today.data) return <ErrorState onRetry={() => void today.refetch()} />;

  const tenantWideScope = pilotMode || (context?.memberships[0]?.branchIds.length ?? 0) === 0;
  const canManagePeople = hasCapability("staff.manage") && hasCapability("contracts.manage");
  const canCaptureAttendance =
    hasCapability("attendance.capture") || hasCapability("attendance.correct");
  const canReviewAttendance = hasCapability("attendance.correct");
  const canReviewLeave = hasCapability("leave.review");
  const canViewPayroll = tenantWideScope && hasCapability("payroll.read");
  const visibleAttention = today.data.attention.filter((item) =>
    item.kind === "leave_begins_today" ? canReviewLeave : canReviewAttendance
  );

  return (
    <main className="workspace-main today-page">
      <TodayHeader
        connectionState={today.connectionState}
        lastUpdatedAt={today.data.summary.lastUpdatedAt}
      />
      <SummaryStrip summary={today.data.summary} />
      <PrincipalCommandDeck
        attentionCount={visibleAttention.length}
        canAddPerson={canManagePeople}
        canCaptureAttendance={canCaptureAttendance}
        canReviewAttention={canReviewAttendance || canReviewLeave}
        canViewPayroll={canViewPayroll}
        payroll={today.data.payroll}
        summary={today.data.summary}
      />
      <div className="today-layout">
        <div className="today-primary">
          <AttentionCard
            canDecide={canReviewAttendance || canReviewLeave}
            items={visibleAttention}
          />
          <StaffStatusList canOpenProfiles={hasCapability("staff.read")} staff={today.data.staff} />
          {canViewPayroll ? <PayrollReadinessCard payroll={today.data.payroll} /> : null}
        </div>
        <AttentionPanel
          attention={visibleAttention}
          canReviewAttendance={canReviewAttendance}
          canReviewLeave={canReviewLeave}
          summary={today.data.summary}
        />
      </div>
    </main>
  );
}
