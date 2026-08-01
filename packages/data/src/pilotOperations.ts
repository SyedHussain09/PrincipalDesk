import type {
  OperationsModuleKey,
  OperationsSnapshot,
  RecordTone
} from "./repositories/operations";

const moduleRecords: Record<
  OperationsModuleKey,
  ReadonlyArray<{
    id: string;
    title: string;
    description: string;
    status: string;
    tone: RecordTone;
    metadata: ReadonlyArray<{ label: string; value: string }>;
  }>
> = {
  attendance: [
    {
      id: "50000000-0000-4000-8000-000000000001",
      title: "Falak Iftikhar",
      description: "HLN-001 · Mathematics",
      status: "missing_check_in",
      tone: "danger",
      metadata: [
        { label: "Shift", value: "08:30 to 16:00" },
        { label: "Source", value: "No event" },
        { label: "Payroll", value: "Blocking" }
      ]
    },
    {
      id: "50000000-0000-4000-8000-000000000002",
      title: "Syed Hussain",
      description: "HLN-002 · Academic coordination",
      status: "present",
      tone: "positive",
      metadata: [
        { label: "First in", value: "08:27" },
        { label: "Source", value: "Kiosk PIN" },
        { label: "Payroll", value: "Clear" }
      ]
    },
    {
      id: "50000000-0000-4000-8000-000000000003",
      title: "Ayesha Fatima",
      description: "HLN-003 · English",
      status: "late_within_grace",
      tone: "info",
      metadata: [
        { label: "First in", value: "08:36" },
        { label: "Source", value: "QR" },
        { label: "Payroll", value: "Clear" }
      ]
    },
    {
      id: "50000000-0000-4000-8000-000000000004",
      title: "Ali",
      description: "HLN-004 · Administration",
      status: "present",
      tone: "positive",
      metadata: [
        { label: "First in", value: "08:18" },
        { label: "Source", value: "Offline sync" },
        { label: "Payroll", value: "Clear" }
      ]
    }
  ],
  exceptions: [
    {
      id: "60000000-0000-4000-8000-000000000001",
      title: "Missing check-in may hold payroll",
      description:
        "Falak has no recorded arrival for a scheduled shift. Evidence is required before payroll lock.",
      status: "awaiting_manager",
      tone: "danger",
      metadata: [
        { label: "Person", value: "Falak Iftikhar" },
        { label: "Date", value: "30 Jul" },
        { label: "Evidence", value: "Not supplied" }
      ]
    },
    {
      id: "60000000-0000-4000-8000-000000000002",
      title: "Leave begins today",
      description: "Two-day annual leave is ready for a management decision.",
      status: "submitted",
      tone: "warning",
      metadata: [
        { label: "Person", value: "Abdullah" },
        { label: "Balance", value: "14 days" },
        { label: "Paid", value: "Yes" }
      ]
    },
    {
      id: "60000000-0000-4000-8000-000000000003",
      title: "Checkout correction requested",
      description: "A staff member supplied a written reason for yesterday’s missing checkout.",
      status: "awaiting_manager",
      tone: "warning",
      metadata: [
        { label: "Person", value: "Syed Hussain" },
        { label: "Requested", value: "16:04" },
        { label: "Payroll", value: "Affected" }
      ]
    }
  ],
  calendar: [
    {
      id: "c1000000-0000-4000-8000-000000000001",
      title: "Standard operations",
      description: "Attendance and payroll policy 2026.1",
      status: "active",
      tone: "positive",
      metadata: [
        { label: "Effective", value: "01 Jan 2026" },
        { label: "Grace", value: "10 minutes" },
        { label: "Divisor", value: "Working days" }
      ]
    },
    {
      id: "c1000000-0000-4000-8000-000000000003",
      title: "Term-break draft",
      description: "Proposed temporary calendar override",
      status: "draft",
      tone: "warning",
      metadata: [
        { label: "Effective", value: "15 Dec 2026" },
        { label: "Applies", value: "Both branches" },
        { label: "Approval", value: "Required" }
      ]
    }
  ],
  people: [
    {
      id: "50000000-0000-4000-8000-000000000001",
      title: "Falak Iftikhar",
      description: "HLN-001 · Teacher",
      status: "active",
      tone: "positive",
      metadata: [
        { label: "Contract", value: "Permanent" },
        { label: "Salary", value: "Effective 01 Aug 2024" },
        { label: "Documents", value: "3 private" }
      ]
    },
    {
      id: "50000000-0000-4000-8000-000000000002",
      title: "Syed Hussain",
      description: "HLN-002 · Academic Coordinator",
      status: "active",
      tone: "positive",
      metadata: [
        { label: "Contract", value: "Permanent" },
        { label: "Shift", value: "Campus day" },
        { label: "Documents", value: "2 private" }
      ]
    },
    {
      id: "50000000-0000-4000-8000-000000000005",
      title: "Abdullah",
      description: "HLN-005 · Science",
      status: "on_leave",
      tone: "info",
      metadata: [
        { label: "Contract", value: "Permanent" },
        { label: "Leave", value: "Pending" },
        { label: "Documents", value: "4 private" }
      ]
    }
  ],
  payroll: [
    {
      id: "71000000-0000-4000-8000-000000000001",
      title: "July 2026",
      description: "24 staff · Working-day policy",
      status: "draft",
      tone: "warning",
      metadata: [
        { label: "Gross", value: "PKR 2,484,000" },
        { label: "Proposals", value: "1 deduction" },
        { label: "Net", value: "PKR 2,484,000" }
      ]
    },
    {
      id: "71000000-0000-4000-8000-000000000000",
      title: "June 2026",
      description: "24 staff · Locked calculation snapshot",
      status: "paid",
      tone: "positive",
      metadata: [
        { label: "Gross", value: "PKR 2,451,500" },
        { label: "Paid", value: "01 Jul" },
        { label: "Payslips", value: "24 generated" }
      ]
    }
  ],
  governance: [
    {
      id: "80000000-0000-4000-8000-000000000001",
      title: "approved · attendance correction",
      description: "Original and corrected values retained",
      status: "recorded",
      tone: "neutral",
      metadata: [
        { label: "Actor", value: "Arooj Fatima (Principal)" },
        { label: "When", value: "Today, 09:42" },
        { label: "Request", value: "req_91b2" }
      ]
    },
    {
      id: "80000000-0000-4000-8000-000000000002",
      title: "generated · payroll run",
      description: "Source fingerprint and policy reference stored",
      status: "recorded",
      tone: "neutral",
      metadata: [
        { label: "Actor", value: "Syed Hussain" },
        { label: "When", value: "Yesterday, 16:20" },
        { label: "Engine", value: "1.0.0" }
      ]
    }
  ],
  administration: [
    {
      id: "20000000-0000-4000-8000-000000000001",
      title: "Arooj Campus",
      description: "Branch ARO-01",
      status: "active",
      tone: "positive",
      metadata: [
        { label: "Timezone", value: "Asia/Karachi" },
        { label: "Staff", value: "16 active" },
        { label: "Geofence", value: "180 m" }
      ]
    },
    {
      id: "20000000-0000-4000-8000-000000000002",
      title: "Fatima Campus",
      description: "Branch FAT-02",
      status: "active",
      tone: "positive",
      metadata: [
        { label: "Timezone", value: "Asia/Karachi" },
        { label: "Staff", value: "8 active" },
        { label: "Geofence", value: "220 m" }
      ]
    }
  ]
};

const metrics: Record<OperationsModuleKey, OperationsSnapshot["metrics"]> = {
  attendance: [
    { label: "Expected", value: "24", detail: "Active roster", tone: "neutral" },
    { label: "Present", value: "19", detail: "Verified today", tone: "positive" },
    { label: "Needs review", value: "3", detail: "Ranked exceptions", tone: "warning" }
  ],
  exceptions: [
    { label: "Open", value: "3", detail: "Ranked by urgency", tone: "warning" },
    { label: "Payroll blocking", value: "1", detail: "Resolve before lock", tone: "danger" },
    { label: "Pending leave", value: "1", detail: "Starts today", tone: "info" }
  ],
  calendar: [
    { label: "Active policies", value: "1", detail: "Effective dated", tone: "positive" },
    { label: "Shift templates", value: "2", detail: "Across this tenant", tone: "neutral" },
    { label: "Draft changes", value: "1", detail: "No live effect", tone: "warning" }
  ],
  people: [
    { label: "Active staff", value: "24", detail: "Across two branches", tone: "positive" },
    { label: "Contracts", value: "24", detail: "Effective records", tone: "neutral" },
    { label: "Private files", value: "71", detail: "Access controlled", tone: "info" }
  ],
  payroll: [
    { label: "Latest net", value: "PKR 2.48m", detail: "July 2026 draft", tone: "positive" },
    { label: "Proposals", value: "1", detail: "Requires approval", tone: "warning" },
    { label: "Freshness", value: "Current", detail: "Source fingerprint", tone: "positive" }
  ],
  governance: [
    { label: "Reports", value: "12", detail: "Operational templates", tone: "neutral" },
    { label: "Exports", value: "Private", detail: "Time-limited files", tone: "info" },
    { label: "Audit", value: "Continuous", detail: "Sensitive changes", tone: "positive" }
  ],
  administration: [
    { label: "Branches", value: "2", detail: "Tenant scoped", tone: "neutral" },
    { label: "Plan", value: "Network", detail: "Active subscription", tone: "positive" },
    { label: "Support", value: "Off", detail: "No active session", tone: "info" }
  ]
};

export function getPilotOperationsSnapshot(module: OperationsModuleKey): OperationsSnapshot {
  return {
    metrics: [...metrics[module]],
    records: [...moduleRecords[module]],
    updatedAt: new Date().toISOString()
  };
}

export function getPilotSelfServiceSnapshot(): OperationsSnapshot {
  return {
    metrics: [
      { label: "Attendance days", value: "26", detail: "July 2026", tone: "neutral" },
      { label: "Open requests", value: "1", detail: "Awaiting manager", tone: "warning" },
      { label: "Payslips", value: "6", detail: "Own records only", tone: "positive" }
    ],
    records: [
      {
        id: "e0000000-0000-4000-8000-000000000001",
        title: "30 July 2026",
        description: "My attendance day",
        status: "missing_check_out",
        tone: "danger",
        metadata: [
          { label: "First in", value: "08:27" },
          { label: "Last out", value: "Not recorded" },
          { label: "Visibility", value: "Only me and authorized managers" }
        ]
      },
      {
        id: "e0000000-0000-4000-8000-000000000002",
        title: "29 July 2026",
        description: "My attendance day",
        status: "present",
        tone: "positive",
        metadata: [
          { label: "First in", value: "08:24" },
          { label: "Last out", value: "16:04" },
          { label: "Visibility", value: "Only me and authorized managers" }
        ]
      },
      {
        id: "e0000000-0000-4000-8000-000000000003",
        title: "June 2026 · PKR 96,000",
        description: "My payroll item and payslip",
        status: "paid",
        tone: "positive",
        metadata: [
          { label: "Net", value: "PKR 96,000" },
          { label: "Paid", value: "01 July 2026" },
          { label: "Visibility", value: "Only me" }
        ]
      },
      {
        id: "e0000000-0000-4000-8000-000000000004",
        title: "15 August to 16 August 2026",
        description: "Annual leave for a family commitment",
        status: "submitted",
        tone: "warning",
        metadata: [
          { label: "Request", value: "Leave" },
          { label: "Balance", value: "14 days after approval" },
          { label: "Visibility", value: "Only me and authorized managers" }
        ]
      }
    ],
    updatedAt: new Date().toISOString()
  };
}
