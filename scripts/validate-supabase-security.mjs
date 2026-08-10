import { readFileSync, readdirSync } from "node:fs";

const migrationDirectory = new URL("../supabase/migrations/", import.meta.url);
const testDirectory = new URL("../supabase/tests/", import.meta.url);
const migrationFiles = readdirSync(migrationDirectory)
  .filter((name) => name.endsWith(".sql"))
  .sort();
const sql = migrationFiles
  .map((name) => readFileSync(new URL(name, migrationDirectory), "utf8"))
  .join("\n");
const tests = readdirSync(testDirectory)
  .filter((name) => name.endsWith(".sql"))
  .map((name) => readFileSync(new URL(name, testDirectory), "utf8"))
  .join("\n");
const edgeHttp = readFileSync(
  new URL("../supabase/functions/_shared/http.ts", import.meta.url),
  "utf8"
);
const exportReportFunction = readFileSync(
  new URL("../supabase/functions/export-report/index.ts", import.meta.url),
  "utf8"
);
const inviteOwnerFunction = readFileSync(
  new URL("../supabase/functions/invite-tenant-owner/index.ts", import.meta.url),
  "utf8"
);
const selfServiceRepository = readFileSync(
  new URL("../packages/data/src/repositories/selfService.ts", import.meta.url),
  "utf8"
);
const operationsRepository = readFileSync(
  new URL("../packages/data/src/repositories/operations.ts", import.meta.url),
  "utf8"
);

const failures = [];
const tables = new Map();
const tablePattern =
  /create\s+table(?:\s+if\s+not\s+exists)?\s+public\.([a-z_]+)\s*\(([\s\S]*?)\n\);/gi;
for (const match of sql.matchAll(tablePattern)) tables.set(match[1], match[2]);

const globalTables = new Set(["tenants", "profiles", "plans", "plan_entitlements", "permissions"]);
for (const [table, definition] of tables) {
  if (!globalTables.has(table) && !/\btenant_id\b/i.test(definition)) {
    failures.push(`public.${table} is missing tenant_id`);
  }
}

const rlsTables = new Set(
  [...sql.matchAll(/alter\s+table\s+public\.([a-z_]+)\s+enable\s+row\s+level\s+security/gi)].map(
    (match) => match[1]
  )
);
for (const block of sql.matchAll(
  /foreach\s+table_name\s+in\s+array\s+array\[([\s\S]*?)\]\s+loop([\s\S]*?)end\s+loop/gi
)) {
  if (/enable\s+row\s+level\s+security/i.test(block[2])) {
    for (const name of block[1].matchAll(/'([a-z_]+)'/g)) rlsTables.add(name[1]);
  }
}
for (const table of tables.keys()) {
  if (!rlsTables.has(table)) failures.push(`public.${table} does not enable RLS`);
}

const policyTables = new Set(
  [...sql.matchAll(/create\s+policy\s+[a-z_]+\s+on\s+public\.([a-z_]+)/gi)].map((match) => match[1])
);
for (const block of sql.matchAll(
  /foreach\s+table_name\s+in\s+array\s+array\[([\s\S]*?)\]\s+loop([\s\S]*?)end\s+loop/gi
)) {
  if (/create\s+policy/i.test(block[2])) {
    for (const name of block[1].matchAll(/'([a-z_]+)'/g)) policyTables.add(name[1]);
  }
}
for (const table of tables.keys()) {
  if (!policyTables.has(table)) failures.push(`public.${table} has no access policy`);
}

const securityDefinerBlocks = [
  ...sql.matchAll(/create\s+or\s+replace\s+function\s+[\s\S]*?security\s+definer([\s\S]*?)\$\$;/gi)
];
for (const [index, block] of securityDefinerBlocks.entries()) {
  if (!/set\s+search_path\s*=/i.test(block[0])) {
    failures.push(`SECURITY DEFINER function ${index + 1} has no fixed search_path`);
  }
}

const requiredEvidence = [
  ["attendance append-only trigger", /attendance_events_immutable/],
  ["payroll lock guard", /payroll_items_lock_guard/],
  ["tenant-private storage read policy", /tenant_private_object_read/],
  ["tenant-private storage write policy", /tenant_private_object_write/],
  ["non-public staff document bucket", /\('staff-private',\s*'staff-private',\s*false/i],
  ["non-public payslip bucket", /\('payroll-private',\s*'payroll-private',\s*false/i],
  ["Realtime attendance publication", /supabase_realtime\s+add\s+table\s+public\.attendance_days/i],
  ["support-session expiry", /expire_support_sessions/],
  ["production system role catalogue", /production_system_role_catalogue_incomplete/],
  ["production tenant workspace bootstrap", /production_tenant_workspace_bootstrap_incomplete/],
  [
    "production tenant-owner permission catalogue",
    /production_tenant_owner_permissions_incomplete/
  ],
  [
    "tenant A/B direct-query isolation test",
    /Tenant A principal cannot read Tenant B by direct ID/i
  ],
  ["RPC isolation test", /Cross-tenant payroll Edge\/RPC path is rejected/i],
  ["Storage isolation test", /Tenant B Storage prefix is not authorized/i],
  ["auditable tenant lifecycle RPC", /update_platform_tenant_status/],
  ["durable tenant settings RPC", /update_tenant_workspace_settings/],
  ["self-service leave RPC", /submit_leave_request/],
  ["tenant-local leave business date", /business_date\s*:=\s*pg_catalog\.timezone/],
  ["payroll payment evidence RPC", /record_payroll_payment/],
  ["capability-aware report job RPC", /create_report_export_job/]
];
for (const [label, pattern] of requiredEvidence) {
  const corpus = label.includes("test") ? tests : sql;
  if (!pattern.test(corpus)) failures.push(`missing ${label}`);
}

for (const [label, pattern] of [
  ["private signed report URL", /createSignedUrl\(storagePath/],
  ["caller-RLS report query", /rowsForReport\(\s*userClient/],
  ["CSV formula neutralization", /\^\\s\*\[=\+\\-@\\t\\r\]/],
  [
    "business-timezone report date",
    /function currentDateInTimezone[\s\S]*Intl\.DateTimeFormat\("en(?:-CA)?",\s*\{[\s\S]*timeZone:\s*timezone[\s\S]*formatToParts\(new Date\(\)\)[\s\S]*query\s*=\s*query\.eq\("local_date",\s*businessDate\)/
  ]
]) {
  if (!pattern.test(exportReportFunction)) failures.push(`missing ${label}`);
}

for (const [label, pattern] of [
  ["existing owner lookup", /findUserByEmail/],
  ["existing owner recovery resend", /resetPasswordForEmail/],
  ["new owner rollback", /userWasCreated[\s\S]*deleteUser/]
]) {
  if (!pattern.test(inviteOwnerFunction)) failures.push(`missing ${label}`);
}

const selfServiceStaffFilters = selfServiceRepository.match(
  /\.eq\("staff_id", profile\.staffId\)/g
);
if ((selfServiceStaffFilters?.length ?? 0) < 5) {
  failures.push("self-service reads are not consistently restricted to the authenticated staff id");
}
const legacySelfServiceStaffFilters = operationsRepository.match(
  /\.eq\("staff_id", profile\.staffId\)/g
);
if ((legacySelfServiceStaffFilters?.length ?? 0) < 3) {
  failures.push("self-service snapshot queries are not restricted to the authenticated staff id");
}

for (const requiredHeader of [
  "authorization",
  "x-client-info",
  "apikey",
  "content-type",
  "x-retry-count"
]) {
  if (!edgeHttp.toLowerCase().includes(requiredHeader)) {
    failures.push(`Edge Function CORS policy is missing ${requiredHeader}`);
  }
}

if (tables.size < 50) failures.push(`expected at least 50 public tables, found ${tables.size}`);
if (securityDefinerBlocks.length < 10) {
  failures.push(
    `expected at least 10 guarded SECURITY DEFINER functions, found ${securityDefinerBlocks.length}`
  );
}

if (failures.length > 0) {
  console.error("Supabase security validation failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(
  `Supabase security validated: ${tables.size} public tables, ${rlsTables.size} RLS tables, ` +
    `${policyTables.size} policy-covered tables, ${securityDefinerBlocks.length} guarded functions, ` +
    `${migrationFiles.length} ordered migrations.`
);
