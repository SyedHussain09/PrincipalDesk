import * as Dialog from "@radix-ui/react-dialog";
import { zodResolver } from "@hookform/resolvers/zod";
import { Clock3, UserRoundPlus, X } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@nizamhq/ui";
import type { OperationsRecord } from "@nizamhq/data";

const captureSchema = z.object({
  staffId: z.string().min(1, "Select a staff member."),
  eventType: z.enum(["check_in", "check_out"]),
  occurredAt: z.string().min(1, "Select the event time."),
  reason: z.string().min(8, "Provide a short operational reason.").max(240)
});

export type CaptureValues = z.infer<typeof captureSchema>;

function localDateTimeValue() {
  const date = new Date();
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function CaptureDialog({
  open,
  staff,
  busy,
  onOpenChange,
  onSubmit,
  onAddStaff
}: {
  open: boolean;
  staff: OperationsRecord[];
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: CaptureValues) => Promise<void>;
  onAddStaff: () => void;
}) {
  const {
    register,
    reset,
    handleSubmit,
    formState: { errors }
  } = useForm<CaptureValues>({
    resolver: zodResolver(captureSchema),
    defaultValues: {
      staffId: staff[0]?.id ?? "",
      eventType: "check_in",
      occurredAt: localDateTimeValue(),
      reason: ""
    }
  });

  useEffect(() => {
    if (!open || staff.length === 0) return;
    reset({
      staffId: staff[0]?.id ?? "",
      eventType: "check_in",
      occurredAt: localDateTimeValue(),
      reason: ""
    });
  }, [open, reset, staff]);

  return (
    <Dialog.Root onOpenChange={onOpenChange} open={open}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content">
          <div className="dialog-heading">
            <span className="icon-frame">
              <Clock3 size={19} aria-hidden="true" />
            </span>
            <div>
              <Dialog.Title>Record attendance event</Dialog.Title>
              <Dialog.Description>
                Manual capture is append-only and will trigger a deterministic recalculation.
              </Dialog.Description>
            </div>
            <Dialog.Close className="icon-button" aria-label="Close">
              <X size={18} />
            </Dialog.Close>
          </div>
          {staff.length === 0 ? (
            <div className="dialog-empty-state">
              <span className="dialog-empty-state__icon">
                <UserRoundPlus size={22} aria-hidden="true" />
              </span>
              <div>
                <strong>Add your first staff member</strong>
                <p>
                  Attendance needs a staff record. PrincipalDesk will create the employee contract
                  and standard shift at the same time.
                </p>
              </div>
              <div className="dialog-actions">
                <Dialog.Close asChild>
                  <Button type="button" variant="secondary">
                    Cancel
                  </Button>
                </Dialog.Close>
                <Button onClick={onAddStaff} type="button">
                  Add staff member
                </Button>
              </div>
            </div>
          ) : (
            <form className="operations-form" onSubmit={handleSubmit(onSubmit)}>
              <label>
                Staff member
                <select {...register("staffId")}>
                  {staff.map((record) => (
                    <option key={record.id} value={record.id}>
                      {record.title}
                    </option>
                  ))}
                </select>
                {errors.staffId ? (
                  <small className="field-error">{errors.staffId.message}</small>
                ) : null}
              </label>
              <div className="form-grid">
                <label>
                  Event
                  <select {...register("eventType")}>
                    <option value="check_in">Check in</option>
                    <option value="check_out">Check out</option>
                  </select>
                </label>
                <label>
                  Local time
                  <input type="datetime-local" {...register("occurredAt")} />
                </label>
              </div>
              <label>
                Reason
                <textarea
                  placeholder="Example: Authorized correction after written evidence"
                  rows={3}
                  {...register("reason")}
                />
                {errors.reason ? (
                  <small className="field-error">{errors.reason.message}</small>
                ) : null}
              </label>
              <div className="dialog-actions">
                <Dialog.Close asChild>
                  <Button type="button" variant="secondary">
                    Cancel
                  </Button>
                </Dialog.Close>
                <Button disabled={busy} type="submit">
                  {busy ? "Recording…" : "Record event"}
                </Button>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
