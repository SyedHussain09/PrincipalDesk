import { useEffect, useMemo, useState, type SyntheticEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Check,
  CircleDollarSign,
  Headphones,
  HeartPulse,
  MailPlus,
  MessageCircleMore,
  Plus,
  ShieldCheck,
  WalletCards,
  X
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Button, StatusBadge } from "@nizamhq/ui";
import { businessConfig, createWhatsAppUrl } from "@nizamhq/config";
import {
  createPlatformTenant,
  EdgeFunctionInvocationError,
  fetchPlatformCommercialSnapshot,
  getPilotPlatformCommercialSnapshot,
  invitePlatformTenantOwner,
  recordManualSubscriptionPayment,
  updatePlatformPlan,
  updatePlatformSubscriptionState,
  updatePlatformTenantStatus,
  type CreatePlatformTenantInput,
  type InviteTenantOwnerResult,
  type InviteTenantOwnerInput,
  type ManualPaymentInput,
  type PlatformCommercialSnapshot,
  type SubscriptionState,
  type TenantCommercialState,
  type UpdatePlatformPlanInput
} from "@nizamhq/data";
import { useAuth } from "../../app/providers/AuthProvider";
import { fetchReleaseManifest } from "../../app/releases";
import { runtimeConfig } from "../../app/runtimeConfig";
import { ErrorState } from "../../components/ErrorState";
import { LoadingScreen } from "../../components/LoadingScreen";

type PlatformAction =
  | {
      kind: "tenant";
      id: string;
      expectedStatus: TenantCommercialState;
      status: Exclude<TenantCommercialState, "archived">;
      reason: string;
    }
  | { kind: "subscription"; id: string; state: SubscriptionState }
  | { kind: "payment"; input: ManualPaymentInput }
  | { kind: "plan"; input: UpdatePlatformPlanInput }
  | { kind: "invite"; input: InviteTenantOwnerInput }
  | { kind: "create-tenant"; input: CreatePlatformTenantInput };

type PlatformNotice = {
  message: string;
  tone: "success" | "error";
};

const planModuleOptions = [
  ["attendance", "Attendance"],
  ["leave", "Leave"],
  ["calendar", "Calendar"],
  ["people", "People"],
  ["payroll", "Payroll"],
  ["reports", "Reports"],
  ["audit", "Audit"]
] as const;

const platformTabs = [
  { label: "Organizations", to: "/platform/tenants", icon: Building2 },
  { label: "Subscriptions", to: "/platform/subscriptions", icon: WalletCards },
  { label: "Plans", to: "/platform/plans", icon: CircleDollarSign },
  { label: "Support", to: "/platform/support", icon: Headphones },
  { label: "Health", to: "/platform/health", icon: HeartPulse }
] as const;

function addBillingPeriod(date: string, interval: "month" | "year"): string {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return date;
  const targetMonth = interval === "month" ? month : month - 1;
  const targetYear = interval === "month" ? year : year + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay)))
    .toISOString()
    .slice(0, 10);
}

function toneForState(state: string): "positive" | "warning" | "danger" | "neutral" | "info" {
  if (["active", "verified", "recorded"].includes(state)) return "positive";
  if (["trialing", "grace", "onboarding"].includes(state)) return "warning";
  if (["restricted", "suspended", "cancelled", "reversed"].includes(state)) return "danger";
  return "neutral";
}

function formatPkr(paisa: number): string {
  if (paisa <= 0) return "Private amount";
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 0
  }).format(paisa / 100);
}

function invitationFailureNotice(error: unknown): string {
  if (!(error instanceof EdgeFunctionInvocationError)) {
    return "The invitation could not be sent. No owner access was created.";
  }

  const reference = error.requestId ? ` Reference: ${error.requestId}.` : "";
  if (error.code === "platform_admin_required" || error.code === "authentication_required") {
    return `Your administrator session has expired. Sign in again, then resend.${reference}`;
  }
  if (error.code === "owner_invitation_failed") {
    return `Supabase could not deliver a fresh secure link. Verify the email address and SMTP delivery, then retry.${reference}`;
  }
  if (error.code === "owner_access_setup_failed") {
    return `Tenant access could not be prepared safely. No new account was retained; an existing account may still receive a harmless recovery email.${reference}`;
  }
  if (error.code === "edge_function_unreachable") {
    return "The invitation service could not be reached. Check the connection and try again.";
  }
  return `The invitation could not be sent. No owner access was created.${reference}`;
}

export default function PlatformPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { tenantId: selectedTenantId } = useParams();
  const queryClient = useQueryClient();
  const { pilotMode, supabase } = useAuth();
  const [pilotSnapshot, setPilotSnapshot] = useState(getPilotPlatformCommercialSnapshot);
  const [notice, setNotice] = useState<PlatformNotice | null>(null);
  const [showCreateTenant, setShowCreateTenant] = useState(false);
  const [paymentSubscriptionId, setPaymentSubscriptionId] = useState<string | null>(null);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [inviteTenantId, setInviteTenantId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["platform-commercial"],
    enabled: !pilotMode && Boolean(supabase),
    queryFn: () => {
      if (!supabase) throw new Error("platform_not_configured");
      return fetchPlatformCommercialSnapshot(supabase);
    }
  });
  const snapshot = pilotMode ? pilotSnapshot : query.data;

  const mutation = useMutation({
    mutationFn: async (action: PlatformAction): Promise<InviteTenantOwnerResult | null> => {
      if (pilotMode) {
        setPilotSnapshot((current) => applyPilotAction(current, action));
        return null;
      }
      if (!supabase) throw new Error("platform_not_configured");
      if (action.kind === "tenant") {
        await updatePlatformTenantStatus(supabase, {
          tenantId: action.id,
          expectedStatus: action.expectedStatus,
          nextStatus: action.status,
          reason: action.reason
        });
      } else if (action.kind === "subscription") {
        await updatePlatformSubscriptionState(supabase, action.id, action.state);
      } else if (action.kind === "payment") {
        await recordManualSubscriptionPayment(supabase, action.input);
      } else if (action.kind === "plan") {
        await updatePlatformPlan(supabase, action.input);
      } else if (action.kind === "invite") {
        return invitePlatformTenantOwner(supabase, action.input, runtimeConfig.supabase);
      } else {
        await createPlatformTenant(supabase, action.input);
      }
      return null;
    },
    onSuccess: async (result, action) => {
      if (!pilotMode) await queryClient.invalidateQueries({ queryKey: ["platform-commercial"] });
      const message =
        action.kind === "payment"
          ? "Payment verified and subscription access renewed."
          : action.kind === "create-tenant"
            ? "Organization created in onboarding state."
            : action.kind === "plan"
              ? "Private plan limits and modules updated."
              : action.kind === "invite"
                ? result?.delivery === "recovery"
                  ? "A fresh secure recovery link was sent to the existing owner account. Ask the owner to check Inbox and Spam."
                  : "A secure activation invitation was sent. Ask the owner to check Inbox and Spam."
                : action.kind === "subscription"
                  ? `Subscription status changed to ${action.state.replaceAll("_", " ")}.`
                  : action.status === "restricted"
                    ? "Organization access restricted. Existing records remain preserved."
                    : "Organization access restored.";
      setNotice({ message, tone: "success" });
      if (action.kind === "payment") setPaymentSubscriptionId(null);
      if (action.kind === "create-tenant") setShowCreateTenant(false);
      if (action.kind === "plan") setEditingPlanId(null);
      if (action.kind === "invite") setInviteTenantId(null);
    },
    onError: (error, action) => {
      if (action.kind === "invite") {
        setNotice({ message: invitationFailureNotice(error), tone: "error" });
        return;
      }
      setNotice({
        message:
          action.kind === "payment"
            ? "Payment was not verified and the renewal date was not changed."
            : action.kind === "create-tenant"
              ? "The organization was not created. No onboarding workspace was added."
              : action.kind === "plan"
                ? "The private plan was not updated. Existing limits remain active."
                : action.kind === "subscription"
                  ? "The subscription status was not changed. Refresh before retrying."
                  : "Organization access was not changed. Refresh before retrying.",
        tone: "error"
      });
    }
  });

  const section = pathname.includes("/subscriptions")
    ? "subscriptions"
    : pathname.includes("/plans")
      ? "plans"
      : pathname.includes("/support")
        ? "support"
        : pathname.includes("/health")
          ? "health"
          : "tenants";

  if (!pilotMode && query.isPending) return <LoadingScreen />;
  if (!pilotMode && query.isError) return <ErrorState onRetry={() => void query.refetch()} />;
  if (!snapshot) return <LoadingScreen />;

  const activeTenants = snapshot.tenants.filter((tenant) => tenant.status === "active").length;
  const monthlySubscriptions = snapshot.subscriptions.filter(
    (subscription) => subscription.billingInterval === "month"
  ).length;
  const dueSoon = snapshot.subscriptions.filter((subscription) => {
    if (!subscription.renewsOn) return false;
    const days =
      (new Date(subscription.renewsOn).getTime() - new Date(snapshot.updatedAt).getTime()) /
      86_400_000;
    return days >= 0 && days <= 30;
  }).length;
  const selectedTenant = snapshot.tenants.find((tenant) => tenant.id === selectedTenantId) ?? null;
  const activePlans = snapshot.plans.filter((plan) => plan.isActive);

  return (
    <main className="workspace-main platform-page">
      <header className="platform-header">
        <div className="platform-header__title">
          <span className="operations-title__icon">
            <ShieldCheck aria-hidden="true" size={24} />
          </span>
          <div>
            <span className="eyebrow">PrincipalDesk owner workspace</span>
            <h1>Platform control</h1>
            <p>Organizations, private plans, manual payments, access and operational health.</p>
          </div>
        </div>
        <div className="platform-header__actions">
          <Button asChild variant="secondary">
            <a
              href={createWhatsAppUrl(businessConfig.whatsapp.supportMessage)}
              rel="noreferrer"
              target="_blank"
            >
              <MessageCircleMore aria-hidden="true" size={17} />
              WhatsApp
            </a>
          </Button>
          <Button
            disabled={activePlans.length === 0}
            onClick={() => setShowCreateTenant(true)}
            title={activePlans.length === 0 ? "No active private plan is available" : undefined}
          >
            <Plus aria-hidden="true" size={17} />
            Add organization
          </Button>
        </div>
      </header>

      <nav aria-label="Platform sections" className="operations-tabs platform-tabs">
        {platformTabs.map(({ label, to, icon: Icon }) => (
          <Link className={pathname.startsWith(to) ? "is-active" : ""} key={to} to={to}>
            <Icon aria-hidden="true" size={15} />
            {label}
          </Link>
        ))}
      </nav>

      {notice ? (
        <div
          className={`operations-notice operations-notice--${notice.tone}`}
          role={notice.tone === "error" ? "alert" : "status"}
        >
          <span>{notice.message}</span>
          <button aria-label="Dismiss" onClick={() => setNotice(null)} type="button">
            <X aria-hidden="true" size={16} />
          </button>
        </div>
      ) : null}

      <section aria-label="Platform summary" className="operations-metrics platform-metrics">
        <article>
          <span>Organizations</span>
          <strong>{snapshot.tenants.length}</strong>
          <small>{activeTenants} active</small>
        </article>
        <article>
          <span>Monthly subscriptions</span>
          <strong>{monthlySubscriptions}</strong>
          <small>Primary commercial model</small>
        </article>
        <article>
          <span>Renewals due</span>
          <strong>{dueSoon}</strong>
          <small>Within 30 days</small>
        </article>
        <article>
          <span>Collection</span>
          <strong>Manual</strong>
          <small>Verified by platform owner</small>
        </article>
      </section>

      {showCreateTenant ? (
        <CreateTenantPanel
          busy={mutation.isPending}
          onCancel={() => setShowCreateTenant(false)}
          onSubmit={(input) => mutation.mutate({ kind: "create-tenant", input })}
          plans={activePlans}
        />
      ) : null}

      {inviteTenantId ? (
        <InviteOwnerPanel
          busy={mutation.isPending}
          key={inviteTenantId}
          onCancel={() => setInviteTenantId(null)}
          onSubmit={(input) => mutation.mutate({ kind: "invite", input })}
          tenant={snapshot.tenants.find((item) => item.id === inviteTenantId)}
        />
      ) : null}

      {section === "tenants" ? (
        <TenantWorkspace
          busy={mutation.isPending}
          onInvite={setInviteTenantId}
          onOpen={(id) => navigate(`/platform/tenants/${id}`)}
          onStatus={(id, status, expectedStatus) =>
            mutation.mutate({
              kind: "tenant",
              id,
              expectedStatus,
              status,
              reason:
                status === "restricted"
                  ? "Platform owner restricted customer access"
                  : "Platform owner restored customer access"
            })
          }
          selected={selectedTenant}
          snapshot={snapshot}
        />
      ) : null}

      {section === "subscriptions" ? (
        <SubscriptionWorkspace
          busy={mutation.isPending}
          onOpenPayment={setPaymentSubscriptionId}
          onState={(id, state) => mutation.mutate({ kind: "subscription", id, state })}
          snapshot={snapshot}
        />
      ) : null}

      {editingPlanId ? (
        <PlanPanel
          busy={mutation.isPending}
          key={editingPlanId}
          onCancel={() => setEditingPlanId(null)}
          onSubmit={(input) => mutation.mutate({ kind: "plan", input })}
          plan={snapshot.plans.find((item) => item.id === editingPlanId)}
        />
      ) : null}

      {section === "plans" ? (
        <PlanWorkspace busy={mutation.isPending} onEdit={setEditingPlanId} snapshot={snapshot} />
      ) : null}
      {section === "support" ? <SupportWorkspace snapshot={snapshot} /> : null}
      {section === "health" ? <HealthWorkspace /> : null}

      {paymentSubscriptionId ? (
        <PaymentPanel
          busy={mutation.isPending}
          onCancel={() => setPaymentSubscriptionId(null)}
          onSubmit={(input) => mutation.mutate({ kind: "payment", input })}
          subscription={snapshot.subscriptions.find((item) => item.id === paymentSubscriptionId)}
        />
      ) : null}
    </main>
  );
}

function TenantWorkspace({
  busy,
  onInvite,
  onOpen,
  onStatus,
  selected,
  snapshot
}: {
  busy: boolean;
  onInvite: (id: string) => void;
  onOpen: (id: string) => void;
  onStatus: (
    id: string,
    status: Exclude<TenantCommercialState, "archived">,
    expectedStatus: TenantCommercialState
  ) => void;
  selected: PlatformCommercialSnapshot["tenants"][number] | null;
  snapshot: PlatformCommercialSnapshot;
}) {
  return (
    <section className="platform-workspace">
      <div className="platform-section-heading">
        <div>
          <span className="eyebrow">Customer organizations</span>
          <h2>{selected ? selected.displayName : "Every organization in one place"}</h2>
          <p>Customer data remains isolated while commercial status stays easy to control.</p>
        </div>
        <StatusBadge tone="positive">{snapshot.tenants.length} managed</StatusBadge>
      </div>
      <div className="tenant-card-grid">
        {snapshot.tenants.map((tenant) => {
          const subscription = snapshot.subscriptions.find((item) => item.tenantId === tenant.id);
          return (
            <article className={selected?.id === tenant.id ? "is-selected" : ""} key={tenant.id}>
              <div className="tenant-card__top">
                <span className="icon-frame">
                  <Building2 aria-hidden="true" size={18} />
                </span>
                <div>
                  <strong>{tenant.displayName}</strong>
                  <small>{tenant.slug}</small>
                </div>
                <StatusBadge tone={toneForState(tenant.status)}>{tenant.status}</StatusBadge>
              </div>
              <dl>
                <div>
                  <dt>Campuses</dt>
                  <dd>{tenant.branchCount}</dd>
                </div>
                <div>
                  <dt>Active staff</dt>
                  <dd>{tenant.activeStaff}</dd>
                </div>
                <div>
                  <dt>Plan</dt>
                  <dd>{subscription?.planName ?? "Not assigned"}</dd>
                </div>
                <div>
                  <dt>Renews</dt>
                  <dd>{subscription?.renewsOn ?? "Not scheduled"}</dd>
                </div>
              </dl>
              <div className="tenant-card__actions">
                <Button
                  disabled={busy}
                  onClick={() => onInvite(tenant.id)}
                  size="compact"
                  variant="quiet"
                >
                  <MailPlus aria-hidden="true" size={15} />
                  Invite owner
                </Button>
                <Button onClick={() => onOpen(tenant.id)} size="compact" variant="secondary">
                  View summary
                </Button>
                <Button
                  disabled={busy}
                  onClick={() =>
                    onStatus(
                      tenant.id,
                      tenant.status === "restricted" ? "active" : "restricted",
                      tenant.status
                    )
                  }
                  size="compact"
                  variant={tenant.status === "restricted" ? "primary" : "quiet"}
                >
                  {tenant.status === "restricted" ? "Restore access" : "Restrict"}
                </Button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function InviteOwnerPanel({
  busy,
  onCancel,
  onSubmit,
  tenant
}: {
  busy: boolean;
  onCancel: () => void;
  onSubmit: (input: InviteTenantOwnerInput) => void;
  tenant: PlatformCommercialSnapshot["tenants"][number] | undefined;
}) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");

  if (!tenant) return null;

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit({
      tenantId: tenant.id,
      fullName: fullName.trim(),
      email: email.trim().toLowerCase()
    });
  };

  return (
    <section className="platform-form-panel" aria-labelledby="invite-owner-title">
      <div className="platform-section-heading platform-section-heading--compact">
        <div>
          <span className="eyebrow">Secure customer handoff</span>
          <h2 id="invite-owner-title">Invite the owner of {tenant.displayName}</h2>
          <p>The invited address receives a one-time Supabase link and full tenant-owner access.</p>
        </div>
        <button aria-label="Close owner invitation" onClick={onCancel} type="button">
          <X aria-hidden="true" size={18} />
        </button>
      </div>
      <form className="platform-form" onSubmit={submit}>
        <label>
          Owner full name
          <input
            autoComplete="name"
            onChange={(event) => setFullName(event.target.value)}
            required
            value={fullName}
          />
        </label>
        <label>
          Owner work email
          <input
            autoComplete="email"
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
        </label>
        <div className="platform-form__actions">
          <Button onClick={onCancel} type="button" variant="secondary">
            Cancel
          </Button>
          <Button disabled={busy} type="submit">
            Send secure invitation
          </Button>
        </div>
      </form>
    </section>
  );
}

function SubscriptionWorkspace({
  busy,
  onOpenPayment,
  onState,
  snapshot
}: {
  busy: boolean;
  onOpenPayment: (id: string) => void;
  onState: (id: string, state: SubscriptionState) => void;
  snapshot: PlatformCommercialSnapshot;
}) {
  return (
    <section className="platform-workspace">
      <div className="platform-section-heading">
        <div>
          <span className="eyebrow">Private subscriptions</span>
          <h2>Monthly-first manual collection</h2>
          <p>No public prices or checkout. You verify payment and control access here.</p>
        </div>
        <StatusBadge tone="info">WhatsApp-led</StatusBadge>
      </div>
      <div className="subscription-register">
        {snapshot.subscriptions.map((subscription) => (
          <article key={subscription.id}>
            <div>
              <strong>{subscription.tenantName}</strong>
              <small>
                {subscription.planName} · {subscription.billingInterval}
              </small>
            </div>
            <div>
              <small>Renews</small>
              <strong>{subscription.renewsOn ?? "Not scheduled"}</strong>
            </div>
            <StatusBadge tone={toneForState(subscription.state)}>{subscription.state}</StatusBadge>
            <select
              aria-label={`Subscription status for ${subscription.tenantName}`}
              disabled={busy}
              onChange={(event) =>
                onState(subscription.id, event.target.value as SubscriptionState)
              }
              value={subscription.state}
            >
              {["trialing", "active", "grace", "restricted", "suspended", "cancelled"].map(
                (state) => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                )
              )}
            </select>
            <Button disabled={busy} onClick={() => onOpenPayment(subscription.id)} size="compact">
              Record payment
            </Button>
          </article>
        ))}
      </div>
      <div className="payment-history">
        <h3>Latest verified payments</h3>
        {snapshot.payments.map((payment) => (
          <div key={payment.id}>
            <span className="icon-frame">
              <Check aria-hidden="true" size={17} />
            </span>
            <div>
              <strong>{payment.tenantName}</strong>
              <small>
                {payment.externalReference} · {payment.paymentMethod}
              </small>
            </div>
            <strong>{formatPkr(payment.amountPaisa)}</strong>
            <span>{payment.periodEndsOn}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function PlanWorkspace({
  busy,
  onEdit,
  snapshot
}: {
  busy: boolean;
  onEdit: (id: string) => void;
  snapshot: PlatformCommercialSnapshot;
}) {
  return (
    <section className="platform-workspace">
      <div className="platform-section-heading">
        <div>
          <span className="eyebrow">Private plan catalogue</span>
          <h2>Monthly and yearly access</h2>
          <p>
            Limits are enforced by entitlements. Pricing remains private and is agreed directly.
          </p>
        </div>
        <StatusBadge tone="positive">Not public</StatusBadge>
      </div>
      <div className="platform-plan-grid">
        {snapshot.plans.length === 0 ? (
          <div className="platform-empty-state" role="status">
            <strong>No private plans are available</strong>
            <p>
              The production catalogue has not been initialized. Refresh after the database
              migration completes or contact PrincipalDesk support.
            </p>
          </div>
        ) : null}
        {snapshot.plans.map((plan) => (
          <article key={plan.id}>
            <span className="icon-frame">
              <WalletCards aria-hidden="true" size={18} />
            </span>
            <small>{plan.code}</small>
            <h3>{plan.name}</h3>
            <p>{plan.description}</p>
            <dl>
              <div>
                <dt>Billing</dt>
                <dd>{plan.billingInterval === "month" ? "Monthly" : "Yearly"}</dd>
              </div>
              <div>
                <dt>Campuses</dt>
                <dd>{plan.branchLimit ?? "Custom"}</dd>
              </div>
              <div>
                <dt>Active staff</dt>
                <dd>{plan.staffLimit ?? "Custom"}</dd>
              </div>
              <div>
                <dt>Devices</dt>
                <dd>{plan.deviceBridgeLimit ?? "Custom"}</dd>
              </div>
            </dl>
            <div className="platform-plan-modules">
              {plan.enabledModules.map((module) => (
                <span key={module}>{module}</span>
              ))}
            </div>
            <Button
              disabled={busy}
              onClick={() => onEdit(plan.id)}
              size="compact"
              variant="secondary"
            >
              Edit limits and modules
            </Button>
          </article>
        ))}
      </div>
    </section>
  );
}

function PlanPanel({
  busy,
  onCancel,
  onSubmit,
  plan
}: {
  busy: boolean;
  onCancel: () => void;
  onSubmit: (input: UpdatePlatformPlanInput) => void;
  plan: PlatformCommercialSnapshot["plans"][number] | undefined;
}) {
  const [name, setName] = useState(plan?.name ?? "");
  const [description, setDescription] = useState(plan?.description ?? "");
  const [billingInterval, setBillingInterval] = useState<"month" | "year">(
    plan?.billingInterval ?? "month"
  );
  const [branchLimit, setBranchLimit] = useState(String(plan?.branchLimit ?? 1));
  const [staffLimit, setStaffLimit] = useState(String(plan?.staffLimit ?? 75));
  const [deviceBridgeLimit, setDeviceBridgeLimit] = useState(String(plan?.deviceBridgeLimit ?? 0));
  const [enabledModules, setEnabledModules] = useState<string[]>(plan?.enabledModules ?? []);

  if (!plan) return null;

  const toggleModule = (module: string) => {
    setEnabledModules((current) =>
      current.includes(module) ? current.filter((item) => item !== module) : [...current, module]
    );
  };
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit({
      planId: plan.id,
      name: name.trim(),
      description: description.trim(),
      billingInterval,
      branchLimit: Number(branchLimit),
      staffLimit: Number(staffLimit),
      deviceBridgeLimit: Number(deviceBridgeLimit),
      enabledModules
    });
  };

  return (
    <section className="platform-form-panel" aria-labelledby="plan-panel-title">
      <div className="platform-section-heading platform-section-heading--compact">
        <div>
          <span className="eyebrow">Private catalogue management</span>
          <h2 id="plan-panel-title">Edit {plan.name}</h2>
          <p>
            Pricing stays private. These limits and modules define what the organization receives.
          </p>
        </div>
        <button aria-label="Close plan editor" onClick={onCancel} type="button">
          <X aria-hidden="true" size={18} />
        </button>
      </div>
      <form className="platform-form" onSubmit={submit}>
        <label>
          Plan name
          <input onChange={(event) => setName(event.target.value)} required value={name} />
        </label>
        <label>
          Billing interval
          <select
            onChange={(event) => setBillingInterval(event.target.value as "month" | "year")}
            value={billingInterval}
          >
            <option value="month">Monthly</option>
            <option value="year">Yearly</option>
          </select>
        </label>
        <label>
          Campus limit
          <input
            min="1"
            onChange={(event) => setBranchLimit(event.target.value)}
            required
            type="number"
            value={branchLimit}
          />
        </label>
        <label>
          Active staff limit
          <input
            min="1"
            onChange={(event) => setStaffLimit(event.target.value)}
            required
            type="number"
            value={staffLimit}
          />
        </label>
        <label>
          Device bridge limit
          <input
            min="0"
            onChange={(event) => setDeviceBridgeLimit(event.target.value)}
            required
            type="number"
            value={deviceBridgeLimit}
          />
        </label>
        <label className="platform-form__wide">
          Description
          <textarea
            onChange={(event) => setDescription(event.target.value)}
            required
            rows={3}
            value={description}
          />
        </label>
        <fieldset className="platform-module-picker platform-form__wide">
          <legend>Enabled modules</legend>
          {planModuleOptions.map(([key, label]) => (
            <label key={key}>
              <input
                checked={enabledModules.includes(key)}
                onChange={() => toggleModule(key)}
                type="checkbox"
              />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        <div className="platform-form__actions">
          <Button onClick={onCancel} type="button" variant="secondary">
            Cancel
          </Button>
          <Button disabled={busy || enabledModules.length === 0} type="submit">
            Save private plan
          </Button>
        </div>
      </form>
    </section>
  );
}

function SupportWorkspace({ snapshot }: { snapshot: PlatformCommercialSnapshot }) {
  const supportUrl = createWhatsAppUrl(businessConfig.whatsapp.supportMessage);
  return (
    <section className="platform-workspace">
      <div className="platform-section-heading">
        <div>
          <span className="eyebrow">Controlled customer assistance</span>
          <h2>Support without permanent access</h2>
          <p>WhatsApp starts the conversation; approved support sessions protect customer data.</p>
        </div>
        <StatusBadge tone="neutral">No active session</StatusBadge>
      </div>
      <div className="platform-support-grid">
        <article>
          <MessageCircleMore aria-hidden="true" size={24} />
          <h3>PrincipalDesk WhatsApp</h3>
          <p>{businessConfig.whatsapp.displayNumber}</p>
          <small>{businessConfig.supportAvailability} contact · Gujranwala, Pakistan</small>
          <Button asChild>
            <a href={supportUrl} rel="noreferrer" target="_blank">
              Open WhatsApp
            </a>
          </Button>
        </article>
        <article>
          <ShieldCheck aria-hidden="true" size={24} />
          <h3>Support-session safety</h3>
          <p>Customer approval, reason, limited capabilities, expiry and audit are required.</p>
          <small>{snapshot.tenants.length} organizations remain isolated by default</small>
        </article>
      </div>
    </section>
  );
}

function HealthWorkspace() {
  const productionRuntime = runtimeConfig.environment === "production";
  const releaseQuery = useQuery({
    queryKey: ["principaldesk-release"],
    queryFn: ({ signal }) => fetchReleaseManifest(signal),
    staleTime: 60_000
  });
  const androidRelease = releaseQuery.data;
  const androidReady =
    androidRelease?.available === true &&
    androidRelease.version === runtimeConfig.appVersion &&
    Boolean(androidRelease.sha256);
  const checks = [
    ["Application build", "ready", "Production bundle, recovery screen and install manifest"],
    ["Tenant isolation", "ready", "RLS and platform-admin boundaries"],
    ["Account access", "ready", "Invite-only sign-in, strong passwords and role boundaries"],
    [
      "Supabase runtime",
      productionRuntime ? "connected" : "required",
      "Production authentication, tenant data and private Storage"
    ],
    [
      "Netlify runtime",
      productionRuntime ? "live" : "required",
      "Production subdomain, security headers, PWA and atomic deployment"
    ],
    ["Browser source privacy", "ready", "Production source maps are disabled"],
    [
      "Encrypted backups",
      productionRuntime ? "configured" : "required",
      "Scheduled database, Auth and Storage export; verify the latest restore drill separately"
    ],
    [
      "Monitoring",
      productionRuntime ? "configured" : "required",
      "Production checks and incident alerts are configured; inspect current alerts separately"
    ],
    [
      "Public policies",
      productionRuntime ? "published" : "required",
      "Terms, privacy, security and support contacts are available"
    ],
    [
      "Signed Android release",
      androidReady ? "published" : "required",
      androidReady
        ? `Version ${androidRelease.version} with published SHA-256 integrity`
        : "Protected signing key, clean-device test and APK manifest"
    ]
  ] as const;
  return (
    <section className="platform-workspace">
      <div className="platform-section-heading">
        <div>
          <span className="eyebrow">Commercial readiness</span>
          <h2>One operational checklist</h2>
          <p>The platform shows exactly what is ready and what requires external account setup.</p>
        </div>
      </div>
      <div className="platform-health-list">
        {checks.map(([name, state, detail]) => (
          <article key={name}>
            <span
              className={`health-indicator health-indicator--${state === "required" ? "required" : "ready"}`}
            />
            <div>
              <strong>{name}</strong>
              <small>{detail}</small>
            </div>
            <StatusBadge
              tone={state === "required" ? "warning" : state === "configured" ? "info" : "positive"}
            >
              {state}
            </StatusBadge>
          </article>
        ))}
      </div>
    </section>
  );
}

function PaymentPanel({
  busy,
  onCancel,
  onSubmit,
  subscription
}: {
  busy: boolean;
  onCancel: () => void;
  onSubmit: (input: ManualPaymentInput) => void;
  subscription: PlatformCommercialSnapshot["subscriptions"][number] | undefined;
}) {
  const periodStart = subscription?.renewsOn ?? new Date().toISOString().slice(0, 10);
  const [amount, setAmount] = useState("");
  const [receivedOn, setReceivedOn] = useState(new Date().toISOString().slice(0, 10));
  const [periodEndsOn, setPeriodEndsOn] = useState(
    addBillingPeriod(periodStart, subscription?.billingInterval ?? "month")
  );
  const [reference, setReference] = useState("");
  const [method, setMethod] = useState("WhatsApp confirmation");
  const [notes, setNotes] = useState("");

  if (!subscription) return null;
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit({
      subscriptionId: subscription.id,
      amountPaisa: Math.round(Number(amount) * 100),
      receivedOn,
      periodEndsOn,
      externalReference: reference.trim(),
      paymentMethod: method.trim(),
      notes: notes.trim()
    });
  };

  return (
    <section className="platform-form-panel" aria-labelledby="payment-panel-title">
      <div className="platform-section-heading platform-section-heading--compact">
        <div>
          <span className="eyebrow">Manual verification</span>
          <h2 id="payment-panel-title">Record payment for {subscription.tenantName}</h2>
          <p>
            Saving activates access and advances the renewal date. No money is transferred here.
          </p>
        </div>
        <button aria-label="Close payment form" onClick={onCancel} type="button">
          <X aria-hidden="true" size={18} />
        </button>
      </div>
      <form className="platform-form" onSubmit={submit}>
        <label>
          Amount received (PKR)
          <input
            min="1"
            onChange={(event) => setAmount(event.target.value)}
            required
            type="number"
            value={amount}
          />
        </label>
        <label>
          Received on
          <input
            onChange={(event) => setReceivedOn(event.target.value)}
            required
            type="date"
            value={receivedOn}
          />
        </label>
        <label>
          Access renewed until
          <input
            min={periodStart}
            onChange={(event) => setPeriodEndsOn(event.target.value)}
            required
            type="date"
            value={periodEndsOn}
          />
        </label>
        <label>
          Payment reference
          <input
            onChange={(event) => setReference(event.target.value)}
            placeholder="Bank, receipt or internal reference"
            required
            value={reference}
          />
        </label>
        <label>
          Confirmation method
          <input onChange={(event) => setMethod(event.target.value)} required value={method} />
        </label>
        <label className="platform-form__wide">
          Internal notes
          <textarea
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Visible only to platform administrators"
            rows={3}
            value={notes}
          />
        </label>
        <div className="platform-form__actions">
          <Button onClick={onCancel} type="button" variant="secondary">
            Cancel
          </Button>
          <Button disabled={busy} type="submit">
            Verify and renew
          </Button>
        </div>
      </form>
    </section>
  );
}

function CreateTenantPanel({
  busy,
  onCancel,
  onSubmit,
  plans
}: {
  busy: boolean;
  onCancel: () => void;
  onSubmit: (input: CreatePlatformTenantInput) => void;
  plans: PlatformCommercialSnapshot["plans"];
}) {
  const [displayName, setDisplayName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [slug, setSlug] = useState("");
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [startsOn, setStartsOn] = useState(new Date().toISOString().slice(0, 10));
  const selectedPlan = useMemo(() => plans.find((plan) => plan.id === planId), [planId, plans]);
  const [renewsOn, setRenewsOn] = useState("");

  useEffect(() => {
    if (!planId && plans[0]) setPlanId(plans[0].id);
  }, [planId, plans]);

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit({
      displayName: displayName.trim(),
      legalName: legalName.trim(),
      slug: slug.trim().toLowerCase(),
      planId,
      startsOn,
      renewsOn:
        renewsOn ||
        addBillingPeriod(startsOn, selectedPlan?.billingInterval === "year" ? "year" : "month")
    });
  };

  return (
    <section className="platform-form-panel" aria-labelledby="tenant-panel-title">
      <div className="platform-section-heading platform-section-heading--compact">
        <div>
          <span className="eyebrow">Repeatable onboarding</span>
          <h2 id="tenant-panel-title">Add a customer organization</h2>
          <p>The organization starts in onboarding until setup and payment are verified.</p>
        </div>
        <button aria-label="Close organization form" onClick={onCancel} type="button">
          <X aria-hidden="true" size={18} />
        </button>
      </div>
      <form className="platform-form" onSubmit={submit}>
        <label>
          Display name
          <input
            onChange={(event) => setDisplayName(event.target.value)}
            required
            value={displayName}
          />
        </label>
        <label>
          Legal name
          <input
            onChange={(event) => setLegalName(event.target.value)}
            required
            value={legalName}
          />
        </label>
        <label>
          Organization code
          <input
            onChange={(event) => setSlug(event.target.value.replace(/[^a-zA-Z0-9-]/g, "-"))}
            placeholder="example-school"
            required
            value={slug}
          />
        </label>
        <label>
          Private plan
          <select onChange={(event) => setPlanId(event.target.value)} required value={planId}>
            {plans.length === 0 ? (
              <option disabled value="">
                No active private plan available
              </option>
            ) : null}
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Starts on
          <input
            onChange={(event) => setStartsOn(event.target.value)}
            required
            type="date"
            value={startsOn}
          />
        </label>
        <label>
          First renewal
          <input
            min={startsOn}
            onChange={(event) => setRenewsOn(event.target.value)}
            type="date"
            value={renewsOn}
          />
        </label>
        <div className="platform-form__actions">
          <Button onClick={onCancel} type="button" variant="secondary">
            Cancel
          </Button>
          <Button disabled={busy || !planId} type="submit">
            Create onboarding workspace
          </Button>
        </div>
      </form>
    </section>
  );
}

function applyPilotAction(
  snapshot: PlatformCommercialSnapshot,
  action: PlatformAction
): PlatformCommercialSnapshot {
  if (action.kind === "tenant") {
    return {
      ...snapshot,
      tenants: snapshot.tenants.map((tenant) =>
        tenant.id === action.id ? { ...tenant, status: action.status } : tenant
      ),
      updatedAt: new Date().toISOString()
    };
  }
  if (action.kind === "subscription") {
    return {
      ...snapshot,
      subscriptions: snapshot.subscriptions.map((subscription) =>
        subscription.id === action.id ? { ...subscription, state: action.state } : subscription
      ),
      updatedAt: new Date().toISOString()
    };
  }
  if (action.kind === "payment") {
    const subscription = snapshot.subscriptions.find(
      (item) => item.id === action.input.subscriptionId
    );
    if (!subscription) return snapshot;
    return {
      ...snapshot,
      tenants: snapshot.tenants.map((tenant) =>
        tenant.id === subscription.tenantId ? { ...tenant, status: "active" } : tenant
      ),
      subscriptions: snapshot.subscriptions.map((item) =>
        item.id === subscription.id
          ? {
              ...item,
              state: "active",
              renewsOn: action.input.periodEndsOn,
              externalReference: action.input.externalReference
            }
          : item
      ),
      payments: [
        {
          id: crypto.randomUUID(),
          tenantId: subscription.tenantId,
          tenantName: subscription.tenantName,
          subscriptionId: subscription.id,
          amountPaisa: action.input.amountPaisa,
          currencyCode: "PKR",
          billingInterval: subscription.billingInterval,
          receivedOn: action.input.receivedOn,
          periodEndsOn: action.input.periodEndsOn,
          externalReference: action.input.externalReference,
          paymentMethod: action.input.paymentMethod,
          state: "verified"
        },
        ...snapshot.payments
      ],
      updatedAt: new Date().toISOString()
    };
  }
  if (action.kind === "plan") {
    return {
      ...snapshot,
      plans: snapshot.plans.map((plan) =>
        plan.id === action.input.planId
          ? {
              ...plan,
              name: action.input.name,
              description: action.input.description,
              billingInterval: action.input.billingInterval,
              branchLimit: action.input.branchLimit,
              staffLimit: action.input.staffLimit,
              deviceBridgeLimit: action.input.deviceBridgeLimit,
              enabledModules: action.input.enabledModules
            }
          : plan
      ),
      subscriptions: snapshot.subscriptions.map((subscription) =>
        subscription.planId === action.input.planId
          ? {
              ...subscription,
              planName: action.input.name,
              billingInterval: action.input.billingInterval
            }
          : subscription
      ),
      updatedAt: new Date().toISOString()
    };
  }
  if (action.kind === "invite") {
    return {
      ...snapshot,
      updatedAt: new Date().toISOString()
    };
  }
  const plan = snapshot.plans.find((item) => item.id === action.input.planId);
  const tenantId = crypto.randomUUID();
  return {
    ...snapshot,
    tenants: [
      ...snapshot.tenants,
      {
        id: tenantId,
        displayName: action.input.displayName,
        legalName: action.input.legalName,
        slug: action.input.slug,
        status: "onboarding",
        branchCount: 0,
        activeStaff: 0,
        createdAt: new Date().toISOString()
      }
    ],
    subscriptions: [
      ...snapshot.subscriptions,
      {
        id: crypto.randomUUID(),
        tenantId,
        tenantName: action.input.displayName,
        planId: action.input.planId,
        planName: plan?.name ?? "Private plan",
        billingInterval: plan?.billingInterval ?? "month",
        state: "trialing",
        startsOn: action.input.startsOn,
        renewsOn: action.input.renewsOn,
        externalReference: null
      }
    ],
    updatedAt: new Date().toISOString()
  };
}
