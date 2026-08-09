import * as Dialog from "@radix-ui/react-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, Building2, Check, UserRoundPlus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@nizamhq/ui";
import type { BranchOption, StaffType } from "@nizamhq/data";

const staffTypeOptions: { value: StaffType; label: string; hint: string }[] = [
  { value: "teacher", label: "Teacher", hint: "Teaching and classroom staff" },
  { value: "management", label: "Management", hint: "Principal and coordinators" },
  { value: "administration", label: "Administration", hint: "Office and operations" },
  { value: "finance", label: "Finance", hint: "Accounts and payroll" },
  { value: "support", label: "Support", hint: "Facilities and support teams" },
  { value: "other", label: "Other", hint: "Any other employee" }
];

const addStaffSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the person's full name.").max(120),
  staffType: z.enum(["teacher", "management", "administration", "finance", "support", "other"]),
  roleLabel: z.string().trim().min(2, "Enter a job title.").max(80),
  workEmail: z.union([z.literal(""), z.email("Enter a valid work email.")]),
  phone: z.string().trim().max(32),
  branchId: z.string().min(1, "Choose the campus where this person works."),
  shiftTemplateId: z.string().min(1, "Choose a working schedule."),
  staffCode: z
    .string()
    .trim()
    .max(32)
    .refine(
      (value) => value.length === 0 || /^[A-Za-z0-9-]+$/.test(value),
      "Use letters, numbers, and hyphens only."
    ),
  joinedOn: z.string().min(1, "Select the joining date."),
  baseSalaryPkr: z
    .string()
    .min(1, "Enter the monthly base salary.")
    .refine(
      (value) => Number.isFinite(Number(value)) && Number(value) >= 0,
      "Enter a valid salary in PKR."
    )
});

export type AddStaffValues = z.infer<typeof addStaffSchema>;

function localDateValue() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function AddStaffDialog({
  open,
  busy,
  branches = [],
  shifts = [],
  defaultBranchId = "",
  errorMessage = null,
  onOpenChange,
  onSubmit
}: {
  open: boolean;
  busy: boolean;
  branches?: BranchOption[];
  shifts?: { id: string; name: string; branchId: string | null }[];
  defaultBranchId?: string;
  errorMessage?: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: AddStaffValues) => Promise<void>;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const wasOpen = useRef(false);
  const previousBranchId = useRef("");
  const errorRef = useRef<HTMLParagraphElement>(null);
  const {
    register,
    control,
    reset,
    setValue,
    handleSubmit,
    trigger,
    formState: { errors }
  } = useForm<AddStaffValues>({
    resolver: zodResolver(addStaffSchema),
    defaultValues: {
      fullName: "",
      staffType: "teacher",
      roleLabel: "",
      workEmail: "",
      phone: "",
      branchId: defaultBranchId,
      shiftTemplateId: "",
      staffCode: "",
      joinedOn: localDateValue(),
      baseSalaryPkr: ""
    }
  });
  const staffType = useWatch({ control, name: "staffType" });
  const branchId = useWatch({ control, name: "branchId" });
  const shiftTemplateId = useWatch({ control, name: "shiftTemplateId" });
  const availableShifts = useMemo(
    () =>
      shifts
        .filter((shift) => shift.branchId === null || shift.branchId === branchId)
        .sort((left, right) => {
          const branchPriority =
            Number(right.branchId === branchId) - Number(left.branchId === branchId);
          return branchPriority || left.name.localeCompare(right.name);
        }),
    [branchId, shifts]
  );
  const branchName = branches.find((branch) => branch.id === branchId)?.name ?? "Selected campus";

  useEffect(() => {
    if (open && !wasOpen.current) {
      setStep(1);
      previousBranchId.current = "";
      reset({
        fullName: "",
        staffType: "teacher",
        roleLabel: "",
        workEmail: "",
        phone: "",
        branchId: defaultBranchId.length > 0 ? defaultBranchId : (branches[0]?.id ?? ""),
        shiftTemplateId: "",
        staffCode: "",
        joinedOn: localDateValue(),
        baseSalaryPkr: ""
      });
    }
    wasOpen.current = open;
  }, [branches, defaultBranchId, open, reset]);

  useEffect(() => {
    if (!open) return;
    const branchChanged = previousBranchId.current !== branchId;
    previousBranchId.current = branchId;
    if (branchChanged) {
      const defaultShiftId = availableShifts[0]?.id ?? "";
      if (defaultShiftId !== shiftTemplateId) {
        setValue("shiftTemplateId", defaultShiftId, { shouldValidate: step === 2 });
      }
      return;
    }
    if (availableShifts.some((shift) => shift.id === shiftTemplateId)) return;
    const nextShiftId = availableShifts[0]?.id ?? "";
    if (nextShiftId === shiftTemplateId) return;
    setValue("shiftTemplateId", nextShiftId, { shouldValidate: step === 2 });
  }, [availableShifts, branchId, open, setValue, shiftTemplateId, step]);

  useEffect(() => {
    if (errorMessage) errorRef.current?.focus();
  }, [errorMessage]);

  async function continueToEmployment() {
    const valid = await trigger(["fullName", "staffType", "roleLabel", "workEmail", "phone"]);
    if (valid) setStep(2);
  }

  return (
    <Dialog.Root onOpenChange={onOpenChange} open={open}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content dialog-content--staff">
          <div className="dialog-heading">
            <span className="icon-frame">
              <UserRoundPlus size={19} aria-hidden="true" />
            </span>
            <div>
              <Dialog.Title>Add a person</Dialog.Title>
              <Dialog.Description>
                Step {step} of 2 · {step === 1 ? "Person and job" : "Campus and employment"}
              </Dialog.Description>
            </div>
            <Dialog.Close className="icon-button" aria-label="Close">
              <X size={18} />
            </Dialog.Close>
          </div>

          <ol className="staff-form-progress" aria-label="Add person progress">
            <li aria-current={step === 1 ? "step" : undefined} className="is-complete">
              {step === 2 ? <Check size={13} /> : "1"} <b>Person</b>
            </li>
            <i />
            <li
              aria-current={step === 2 ? "step" : undefined}
              className={step === 2 ? "is-active" : ""}
            >
              2 <b>Employment</b>
            </li>
          </ol>

          <form className="operations-form staff-wizard" onSubmit={handleSubmit(onSubmit)}>
            {step === 1 ? (
              <div className="staff-wizard__step">
                <label>
                  Full name
                  <input
                    autoComplete="name"
                    autoFocus
                    placeholder="Example: Falak Iftikhar"
                    {...register("fullName")}
                  />
                  {errors.fullName ? (
                    <small className="field-error">{errors.fullName.message}</small>
                  ) : null}
                </label>

                <fieldset className="staff-type-fieldset">
                  <legend>What kind of team member is this?</legend>
                  <div className="staff-type-grid">
                    {staffTypeOptions.map((option) => (
                      <label
                        className={staffType === option.value ? "is-selected" : ""}
                        key={option.value}
                      >
                        <input type="radio" value={option.value} {...register("staffType")} />
                        <span>
                          <strong>{option.label}</strong>
                          <small>{option.hint}</small>
                        </span>
                        <Check size={15} aria-hidden="true" />
                      </label>
                    ))}
                  </div>
                </fieldset>

                <label>
                  Job title or designation
                  <input placeholder="Example: Mathematics Teacher" {...register("roleLabel")} />
                  {errors.roleLabel ? (
                    <small className="field-error">{errors.roleLabel.message}</small>
                  ) : null}
                </label>

                <div className="form-grid">
                  <label>
                    Phone <span className="field-optional">Optional</span>
                    <input
                      autoComplete="tel"
                      placeholder="+92 300 0000000"
                      type="tel"
                      {...register("phone")}
                    />
                    {errors.phone ? (
                      <small className="field-error">{errors.phone.message}</small>
                    ) : null}
                  </label>
                  <label>
                    Work email <span className="field-optional">Optional</span>
                    <input
                      autoComplete="email"
                      placeholder="name@school.edu.pk"
                      type="email"
                      {...register("workEmail")}
                    />
                    {errors.workEmail ? (
                      <small className="field-error">{errors.workEmail.message}</small>
                    ) : (
                      <small className="field-help">
                        Contact detail only; it does not create app access.
                      </small>
                    )}
                  </label>
                </div>
              </div>
            ) : (
              <div className="staff-wizard__step">
                <div className="staff-campus-assurance">
                  <Building2 size={18} />
                  <span>
                    <strong>{branchName}</strong>
                    <small>The campus is shown clearly before anything is created.</small>
                  </span>
                </div>

                <label>
                  Campus
                  <select {...register("branchId")}>
                    <option value="">Choose a campus</option>
                    {branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name} · {branch.code}
                      </option>
                    ))}
                  </select>
                  {errors.branchId ? (
                    <small className="field-error">{errors.branchId.message}</small>
                  ) : null}
                </label>

                <label>
                  Working schedule
                  <select {...register("shiftTemplateId")}>
                    <option value="">Choose a schedule</option>
                    {availableShifts.map((shift) => (
                      <option key={shift.id} value={shift.id}>
                        {shift.name}
                      </option>
                    ))}
                  </select>
                  {errors.shiftTemplateId ? (
                    <small className="field-error">{errors.shiftTemplateId.message}</small>
                  ) : (
                    <small className="field-help">
                      Only schedules available at this campus are shown.
                    </small>
                  )}
                </label>

                <div className="form-grid">
                  <label>
                    Joining date
                    <input type="date" {...register("joinedOn")} />
                    {errors.joinedOn ? (
                      <small className="field-error">{errors.joinedOn.message}</small>
                    ) : null}
                  </label>
                  <label>
                    Monthly base salary (PKR)
                    <input
                      inputMode="numeric"
                      min="0"
                      placeholder="Example: 65000"
                      step="1"
                      type="number"
                      {...register("baseSalaryPkr")}
                    />
                    {errors.baseSalaryPkr ? (
                      <small className="field-error">{errors.baseSalaryPkr.message}</small>
                    ) : null}
                  </label>
                </div>

                <label>
                  Staff code <span className="field-optional">Optional</span>
                  <input
                    autoCapitalize="characters"
                    placeholder="Generated automatically if left blank"
                    {...register("staffCode")}
                  />
                  {errors.staffCode ? (
                    <small className="field-error">{errors.staffCode.message}</small>
                  ) : (
                    <small className="field-help">
                      PrincipalDesk creates the next campus code automatically.
                    </small>
                  )}
                </label>

                <div className="dialog-assurance">
                  <strong>Ready immediately after creation</strong>
                  <span>
                    The person receives a staff record, job designation, employment contract,
                    salary, and the campus default schedule. They then appear in attendance and
                    payroll.
                  </span>
                </div>
              </div>
            )}

            {errorMessage ? (
              <p className="form-error" ref={errorRef} role="alert" tabIndex={-1}>
                {errorMessage}
              </p>
            ) : null}

            <div className="dialog-actions staff-wizard__actions">
              {step === 1 ? (
                <>
                  <Dialog.Close asChild>
                    <Button type="button" variant="secondary">
                      Cancel
                    </Button>
                  </Dialog.Close>
                  <Button onClick={() => void continueToEmployment()} type="button">
                    Continue <ArrowRight size={16} />
                  </Button>
                </>
              ) : (
                <>
                  <Button onClick={() => setStep(1)} type="button" variant="secondary">
                    <ArrowLeft size={16} /> Back
                  </Button>
                  <Button disabled={busy} type="submit">
                    {busy ? "Creating person…" : "Create person"}
                  </Button>
                </>
              )}
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
