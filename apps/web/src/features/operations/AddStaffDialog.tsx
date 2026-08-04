import * as Dialog from "@radix-ui/react-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { UserRoundPlus, X } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@nizamhq/ui";

const addStaffSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the staff member's full name.").max(120),
  staffCode: z
    .string()
    .trim()
    .min(2, "Use a staff code with at least 2 characters.")
    .max(32)
    .regex(/^[A-Za-z0-9-]+$/, "Use letters, numbers, and hyphens only."),
  roleLabel: z.string().trim().min(2, "Enter a role or designation.").max(80),
  workEmail: z.union([z.literal(""), z.email("Enter a valid work email.")]),
  phone: z.string().trim().max(32),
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
  onOpenChange,
  onSubmit
}: {
  open: boolean;
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: AddStaffValues) => Promise<void>;
}) {
  const {
    register,
    reset,
    handleSubmit,
    formState: { errors }
  } = useForm<AddStaffValues>({
    resolver: zodResolver(addStaffSchema),
    defaultValues: {
      fullName: "",
      staffCode: "",
      roleLabel: "Teacher",
      workEmail: "",
      phone: "",
      joinedOn: localDateValue(),
      baseSalaryPkr: ""
    }
  });

  useEffect(() => {
    if (!open) return;
    reset({
      fullName: "",
      staffCode: "",
      roleLabel: "Teacher",
      workEmail: "",
      phone: "",
      joinedOn: localDateValue(),
      baseSalaryPkr: ""
    });
  }, [open, reset]);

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
              <Dialog.Title>Add a staff member</Dialog.Title>
              <Dialog.Description>
                Creates the staff record, employment contract, and standard shift assignment in one
                secure step.
              </Dialog.Description>
            </div>
            <Dialog.Close className="icon-button" aria-label="Close">
              <X size={18} />
            </Dialog.Close>
          </div>

          <form className="operations-form" onSubmit={handleSubmit(onSubmit)}>
            <div className="form-grid">
              <label>
                Full name
                <input
                  autoComplete="name"
                  placeholder="Example: Falak Iftikhar"
                  {...register("fullName")}
                />
                {errors.fullName ? (
                  <small className="field-error">{errors.fullName.message}</small>
                ) : null}
              </label>
              <label>
                Staff code
                <input
                  autoCapitalize="characters"
                  placeholder="Example: STF-001"
                  {...register("staffCode")}
                />
                {errors.staffCode ? (
                  <small className="field-error">{errors.staffCode.message}</small>
                ) : null}
              </label>
            </div>

            <div className="form-grid">
              <label>
                Role or designation
                <input placeholder="Example: Teacher" {...register("roleLabel")} />
                {errors.roleLabel ? (
                  <small className="field-error">{errors.roleLabel.message}</small>
                ) : null}
              </label>
              <label>
                Joining date
                <input type="date" {...register("joinedOn")} />
                {errors.joinedOn ? (
                  <small className="field-error">{errors.joinedOn.message}</small>
                ) : null}
              </label>
            </div>

            <div className="form-grid">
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
                ) : null}
              </label>
            </div>

            <label>
              Phone <span className="field-optional">Optional</span>
              <input
                autoComplete="tel"
                placeholder="+92 300 0000000"
                type="tel"
                {...register("phone")}
              />
              {errors.phone ? <small className="field-error">{errors.phone.message}</small> : null}
            </label>

            <div className="dialog-assurance">
              <strong>Ready for attendance and payroll</strong>
              <span>
                The customer can edit detailed contract terms after the first staff record is
                created.
              </span>
            </div>

            <div className="dialog-actions">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary">
                  Cancel
                </Button>
              </Dialog.Close>
              <Button disabled={busy} type="submit">
                {busy ? "Creating staff member..." : "Create staff member"}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
