import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it } from "vitest";
import { localization } from "@nizamhq/localization";
import { SummaryStrip } from "./SummaryStrip";

describe("SummaryStrip", () => {
  it("renders the five operational totals", () => {
    render(
      <I18nextProvider i18n={localization}>
        <SummaryStrip
          summary={{
            localDate: "2026-07-30",
            expected: 28,
            present: 24,
            late: 2,
            absent: 1,
            onLeave: 3,
            missingCheckIn: 1,
            missingCheckOut: 0,
            pendingLeave: 0,
            openCorrections: 0,
            offlinePending: 0,
            payrollBlocking: 1,
            lastUpdatedAt: "2026-07-30T04:00:00.000Z"
          }}
        />
      </I18nextProvider>
    );

    expect(screen.getByText("Expected")).toBeInTheDocument();
    expect(screen.getByText("24")).toBeInTheDocument();
    expect(screen.getByText("On leave")).toBeInTheDocument();
  });
});
