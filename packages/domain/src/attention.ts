import type { AttentionItem, ExceptionPriorityKind } from "./types";

const priorityOrder: Record<ExceptionPriorityKind, number> = {
  payroll_blocking: 1,
  missing_check_in: 2,
  missing_check_out: 3,
  leave_begins_today: 4,
  correction_request: 5,
  device_import_failure: 6,
  informational: 7
};

export function rankAttentionItems(items: readonly AttentionItem[]): AttentionItem[] {
  return [...items].sort((left, right) => {
    const priorityDifference = priorityOrder[left.kind] - priorityOrder[right.kind];
    if (priorityDifference !== 0) return priorityDifference;
    return left.localDate.localeCompare(right.localDate) || left.id.localeCompare(right.id);
  });
}

export function getPriorityPosition(kind: ExceptionPriorityKind): number {
  return priorityOrder[kind];
}
