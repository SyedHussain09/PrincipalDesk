import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CaptureDialog } from "./CaptureDialog";

describe("CaptureDialog", () => {
  it("guides a new customer to create staff instead of rendering an empty selector", () => {
    const onAddStaff = vi.fn();

    render(
      <CaptureDialog
        busy={false}
        canAddStaff
        onAddStaff={onAddStaff}
        onOpenChange={() => undefined}
        onSubmit={() => Promise.resolve()}
        open
        staff={[]}
      />
    );

    expect(screen.getByText("Add your first staff member")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add staff member" }));
    expect(onAddStaff).toHaveBeenCalledOnce();
  });

  it("does not offer staff creation without people-management access", () => {
    render(
      <CaptureDialog
        busy={false}
        canAddStaff={false}
        onAddStaff={() => undefined}
        onOpenChange={() => undefined}
        onSubmit={() => Promise.resolve()}
        open
        staff={[]}
      />
    );

    expect(screen.queryByRole("button", { name: "Add staff member" })).not.toBeInTheDocument();
    expect(screen.getByText(/authorized people manager/i)).toBeInTheDocument();
  });

  it("preselects the first staff member and current local time", () => {
    render(
      <CaptureDialog
        busy={false}
        onAddStaff={() => undefined}
        onOpenChange={() => undefined}
        onSubmit={() => Promise.resolve()}
        open
        staff={[
          {
            id: "staff-1",
            title: "Falak Iftikhar",
            description: "STF-001",
            status: "expected",
            tone: "neutral",
            metadata: []
          }
        ]}
      />
    );

    expect(screen.getAllByRole("combobox")[0]).toHaveValue("staff-1");
    expect(screen.getByDisplayValue("Falak Iftikhar")).toBeInTheDocument();
    expect(document.querySelector('input[type="datetime-local"]')).not.toHaveValue("");
  });
});
