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

export default function TodayPage() {
  const today = useTodayWorkspace();
  if (today.isLoading) return <LoadingScreen />;
  if (today.isError || !today.data) return <ErrorState onRetry={() => void today.refetch()} />;

  return (
    <main className="workspace-main today-page">
      <TodayHeader
        connectionState={today.connectionState}
        lastUpdatedAt={today.data.summary.lastUpdatedAt}
      />
      <SummaryStrip summary={today.data.summary} />
      <PrincipalCommandDeck
        attentionCount={today.data.attention.length}
        payroll={today.data.payroll}
        summary={today.data.summary}
      />
      <div className="today-layout">
        <div className="today-primary">
          <AttentionCard items={today.data.attention} />
          <StaffStatusList staff={today.data.staff} />
          <PayrollReadinessCard payroll={today.data.payroll} />
        </div>
        <AttentionPanel attention={today.data.attention} summary={today.data.summary} />
      </div>
    </main>
  );
}
