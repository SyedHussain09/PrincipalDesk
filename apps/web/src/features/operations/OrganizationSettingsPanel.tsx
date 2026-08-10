import { useEffect, useState } from "react";
import { Building2, Clock3, Globe2, Landmark, Mail } from "lucide-react";
import { Button, StatusBadge } from "@nizamhq/ui";

export type OrganizationSettingsValues = {
  attendanceDayCloseTime: string;
  dateFormat: string;
  enabledLocales: string[];
  payrollDay: number;
  supportEmail: string;
};

export type OrganizationSettingsView = OrganizationSettingsValues & {
  currencyCode: string;
  displayName: string;
  locale: string;
  timezone: string;
};

const localeOptions = [
  { value: "en", label: "English" },
  { value: "ur", label: "Urdu" }
] as const;

export function OrganizationSettingsPanel({
  busy,
  canEdit,
  error,
  onSave,
  settings
}: {
  busy: boolean;
  canEdit: boolean;
  error: string | null;
  onSave: (values: OrganizationSettingsValues) => void;
  settings: OrganizationSettingsView;
}) {
  const [attendanceDayCloseTime, setAttendanceDayCloseTime] = useState(
    settings.attendanceDayCloseTime
  );
  const [dateFormat, setDateFormat] = useState(settings.dateFormat);
  const [enabledLocales, setEnabledLocales] = useState(settings.enabledLocales);
  const [payrollDay, setPayrollDay] = useState(settings.payrollDay);
  const [supportEmail, setSupportEmail] = useState(settings.supportEmail);

  useEffect(() => {
    setAttendanceDayCloseTime(settings.attendanceDayCloseTime);
    setDateFormat(settings.dateFormat);
    setEnabledLocales(settings.enabledLocales);
    setPayrollDay(settings.payrollDay);
    setSupportEmail(settings.supportEmail);
  }, [
    settings.attendanceDayCloseTime,
    settings.dateFormat,
    settings.enabledLocales,
    settings.payrollDay,
    settings.supportEmail
  ]);

  const valid =
    attendanceDayCloseTime.length > 0 &&
    dateFormat.length > 0 &&
    enabledLocales.length > 0 &&
    payrollDay >= 1 &&
    payrollDay <= 28 &&
    (!supportEmail || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail));

  return (
    <section className="organization-settings" aria-labelledby="organization-settings-title">
      <div className="module-workspace__heading">
        <span className="icon-frame">
          <Building2 size={19} aria-hidden="true" />
        </span>
        <div>
          <span className="eyebrow">Persisted organization settings</span>
          <h2 id="organization-settings-title">{settings.displayName}</h2>
          <p>These operational defaults are read from and saved to this organization only.</p>
        </div>
        <StatusBadge tone={canEdit ? "positive" : "info"}>
          {canEdit ? "editable" : "read only"}
        </StatusBadge>
      </div>

      <dl className="organization-settings__identity">
        <div>
          <dt>
            <Globe2 size={15} aria-hidden="true" /> Timezone
          </dt>
          <dd>{settings.timezone}</dd>
        </div>
        <div>
          <dt>
            <Landmark size={15} aria-hidden="true" /> Payroll currency
          </dt>
          <dd>{settings.currencyCode}</dd>
        </div>
        <div>
          <dt>
            <Globe2 size={15} aria-hidden="true" /> Account locale
          </dt>
          <dd>{settings.locale}</dd>
        </div>
      </dl>

      <form
        className="organization-settings__form"
        onSubmit={(event) => {
          event.preventDefault();
          if (canEdit && valid) {
            onSave({
              attendanceDayCloseTime,
              dateFormat,
              enabledLocales,
              payrollDay,
              supportEmail: supportEmail.trim()
            });
          }
        }}
      >
        <label>
          <span>
            <Clock3 size={15} aria-hidden="true" /> Attendance day closes
          </span>
          <input
            disabled={!canEdit}
            onChange={(event) => setAttendanceDayCloseTime(event.target.value)}
            required
            type="time"
            value={attendanceDayCloseTime}
          />
          <small>Late device events after this time are handled on the next review.</small>
        </label>
        <label>
          <span>
            <Landmark size={15} aria-hidden="true" /> Default payroll day
          </span>
          <input
            disabled={!canEdit}
            max={28}
            min={1}
            onChange={(event) => setPayrollDay(event.target.valueAsNumber)}
            required
            type="number"
            value={payrollDay}
          />
          <small>Choose day 1 to 28 so every calendar month is valid.</small>
        </label>
        <label>
          <span>
            <Globe2 size={15} aria-hidden="true" /> Date format
          </span>
          <select
            disabled={!canEdit}
            onChange={(event) => setDateFormat(event.target.value)}
            value={dateFormat}
          >
            <option value="dd MMM yyyy">30 Jul 2026</option>
            <option value="dd-MM-yyyy">30-07-2026</option>
            <option value="yyyy-MM-dd">2026-07-30</option>
          </select>
          <small>Used for operational dates shown to staff and managers.</small>
        </label>
        <label>
          <span>
            <Mail size={15} aria-hidden="true" /> Support email
          </span>
          <input
            disabled={!canEdit}
            onChange={(event) => setSupportEmail(event.target.value)}
            placeholder="support@organization.example"
            type="email"
            value={supportEmail}
          />
          <small>Optional contact displayed to members who need organization help.</small>
        </label>
        <fieldset disabled={!canEdit}>
          <legend>Enabled languages</legend>
          {localeOptions.map((option) => (
            <label key={option.value}>
              <input
                checked={enabledLocales.includes(option.value)}
                onChange={(event) =>
                  setEnabledLocales((current) =>
                    event.target.checked
                      ? [...new Set([...current, option.value])]
                      : current.filter((locale) => locale !== option.value)
                  )
                }
                type="checkbox"
              />
              {option.label}
            </label>
          ))}
        </fieldset>
        {error ? (
          <p className="organization-settings__error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="organization-settings__actions">
          {!canEdit ? (
            <p>Your role can view these settings but cannot change them.</p>
          ) : (
            <Button disabled={!valid || busy} type="submit">
              {busy ? "Saving…" : "Save organization settings"}
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}
