import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { type CapsuleOption, CapsuleSelector } from "./capsule-selector";

afterEach(cleanup);

type View = "all" | "live" | "done";

const options: CapsuleOption<View>[] = [
  { value: "all", label: "All" },
  { value: "live", label: "Live" },
  { value: "done", label: "Done" },
];

function Harness({ onChange }: { onChange?: (v: View) => void }) {
  const [value, setValue] = useState<View>("all");
  return (
    <CapsuleSelector
      aria-label="View"
      options={options}
      value={value}
      onChange={(v) => {
        setValue(v);
        onChange?.(v);
      }}
    />
  );
}

describe("CapsuleSelector", () => {
  it("exposes a tablist with the active option selected", () => {
    render(<Harness />);

    expect(screen.getByRole("tablist", { name: "View" })).toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(screen.getByRole("tab", { name: "All" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Live" })).toHaveAttribute("aria-selected", "false");
  });

  it("calls onChange when an option is clicked", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    fireEvent.click(screen.getByRole("tab", { name: "Live" }));

    expect(onChange).toHaveBeenCalledWith("live");
    expect(screen.getByRole("tab", { name: "Live" })).toHaveAttribute("aria-selected", "true");
  });

  it("moves the selection with arrow keys", () => {
    render(<Harness />);

    fireEvent.keyDown(screen.getByRole("tab", { name: "All" }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Live" })).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(screen.getByRole("tab", { name: "Live" }), { key: "End" });
    expect(screen.getByRole("tab", { name: "Done" })).toHaveAttribute("aria-selected", "true");
  });

  it("hides labels but keeps accessible names in icon-only mode", () => {
    render(
      <CapsuleSelector
        iconOnly
        options={[{ value: "a", label: "Alpha", icon: <svg data-testid="icon-a" /> }]}
        value="a"
        onChange={() => {}}
      />,
    );

    expect(screen.getByRole("tab", { name: "Alpha" })).toBeInTheDocument();
    expect(screen.queryByText("Alpha")).not.toBeInTheDocument();
  });
});
