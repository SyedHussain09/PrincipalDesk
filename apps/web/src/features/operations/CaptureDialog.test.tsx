import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CaptureDialog } from "./CaptureDialog";

describe("CaptureDialog", () => {
  it("guides a new customer to create staff instead of rendering an empty selector", () => {
    const onAddStaff = vi.fn();

    render(
      <CaptureDialog
        busy={false}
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
});
