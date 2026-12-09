import { Inbox } from "@/shared/icons";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { StatCard } from "../layout/stat-card";
import { ChartCard } from "./chart-card";
import { MetricCard } from "./metric-card";

afterEach(cleanup);

describe("MetricCard", () => {
  it("renders label, value and hint", () => {
    render(<MetricCard label="Active sessions" value="128" hint="Last 24 hours" tone="income" />);

    expect(screen.getByText("Active sessions")).toBeInTheDocument();
    expect(screen.getByText("128")).toHaveClass("tabular-nums", "text-status-safe");
    expect(screen.getByText("Last 24 hours")).toBeInTheDocument();
  });

  it("falls back to neutral tone and hides the icon chip when no icon is given", () => {
    const { container } = render(<MetricCard label="Total" value="9" />);

    expect(screen.getByText("9")).toHaveClass("text-foreground");
    expect(container.querySelector("[aria-hidden]")).toBeNull();
  });
});

describe("ChartCard", () => {
  it("renders a titled region with its chart body and action", () => {
    render(
      <ChartCard
        title="Alerts per hour"
        subtitle="Today"
        action={<button type="button">Export</button>}
      >
        <div>chart-body</div>
      </ChartCard>,
    );

    expect(screen.getByRole("heading", { name: "Alerts per hour" })).toBeInTheDocument();
    expect(screen.getByText("Today")).toBeInTheDocument();
    expect(screen.getByText("chart-body")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export" })).toBeInTheDocument();
  });
});

describe("StatCard", () => {
  it("maps metric tone aliases to status colours", () => {
    render(<StatCard label="Flags" value="3" icon={Inbox} tone="expense" />);

    expect(screen.getByText("3")).toHaveClass("tabular-nums", "text-status-alert");
  });

  it("renders the hero variant with decorative blobs only", () => {
    const { container } = render(<StatCard hero label="Score" value="98" icon={Inbox} />);

    expect(container.querySelectorAll("[aria-hidden]:not(svg)").length).toBe(2);
    expect(screen.getByText("98")).toBeInTheDocument();
  });
});
