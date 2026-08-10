import { Check, Circle, ClipboardCheck, Landmark, UserRoundPlus } from "lucide-react";
import { Button } from "@nizamhq/ui";
import type { OperationsModuleKey, WorkspaceSetupState } from "@nizamhq/data";

export function WorkspaceLaunchpad({
  module,
  state,
  canAddStaff,
  canGeneratePayroll,
  canRecordAttendance,
  onAddStaff,
  onRecordAttendance,
  onGeneratePayroll
}: {
  module: OperationsModuleKey;
  state: WorkspaceSetupState;
  canAddStaff: boolean;
  canGeneratePayroll: boolean;
  canRecordAttendance: boolean;
  onAddStaff: () => void;
  onRecordAttendance: () => void;
  onGeneratePayroll: () => void;
}) {
  const steps = [
    { label: "Main branch ready", done: state.branchReady },
    {
      label: "Work schedule and policy ready",
      done: state.shiftCount > 0 && state.activePolicyCount > 0
    },
    {
      label: "First staff member and contract",
      done: state.staffCount > 0 && state.contractedStaffCount > 0
    },
    { label: "Current payroll period ready", done: state.openPayrollPeriodCount > 0 }
  ];
  const completed = steps.filter((step) => step.done).length;
  const staffReady = state.staffCount > 0 && state.contractedStaffCount > 0;

  if (completed === steps.length) return null;

  const action = !staffReady
    ? {
        label: "Add first staff member",
        icon: UserRoundPlus,
        onClick: onAddStaff,
        allowed: canAddStaff
      }
    : module === "payroll"
      ? {
          label: "Generate payroll draft",
          icon: Landmark,
          onClick: onGeneratePayroll,
          allowed: canGeneratePayroll
        }
      : {
          label: "Record first attendance",
          icon: ClipboardCheck,
          onClick: onRecordAttendance,
          allowed: canRecordAttendance
        };
  const ActionIcon = action.icon;

  return (
    <section className="workspace-launchpad" aria-labelledby="workspace-launchpad-title">
      <div className="workspace-launchpad__copy">
        <span className="eyebrow">Customer launch</span>
        <h2 id="workspace-launchpad-title">Start real daily operations</h2>
        <p>
          PrincipalDesk has prepared the secure foundation. Complete the remaining step, then use
          attendance and payroll with live customer data.
        </p>
        <Button disabled={!action.allowed} onClick={action.onClick}>
          <ActionIcon size={16} /> {action.label}
        </Button>
        {!action.allowed ? (
          <small>
            Your role can view launch progress, but an authorized manager must complete this step.
          </small>
        ) : null}
      </div>
      <div className="workspace-launchpad__progress">
        <div>
          <strong>
            {completed} of {steps.length} ready
          </strong>
          <span>{Math.round((completed / steps.length) * 100)}% complete</span>
        </div>
        <div className="workspace-launchpad__bar" aria-hidden="true">
          <span style={{ width: `${(completed / steps.length) * 100}%` }} />
        </div>
        <ul>
          {steps.map((step) => (
            <li className={step.done ? "is-done" : ""} key={step.label}>
              {step.done ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Circle size={15} aria-hidden="true" />
              )}
              <span>{step.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
