import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import { HomePage } from "./home-page";

describe("HomePage hero lockup", () => {
  afterEach(cleanup);

  it("renders LCC, the animated Knowing Eye and WCC in one row with identical side logos", () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    const lockup = screen.getByTestId("hero-lockup");
    const children = Array.from(lockup.children);
    expect(children).toHaveLength(3);

    const lcc = within(lockup).getByRole("img", { name: /Legacy College of Compostela logo/ });
    const wcc = within(lockup).getByRole("img", { name: /Wellness and Care Center logo/ });
    const eye = within(lockup).getByRole("img", { name: "Knowing Eye" });

    expect(children[0]).toBe(lcc);
    expect(children[2]).toBe(wcc);
    expect(children[1].contains(eye)).toBe(true);

    // Same box and ring treatment on both side logos.
    expect(lcc.getAttribute("class")).toBe(wcc.getAttribute("class"));
    expect(lcc.className).toContain("h-12");
    expect(lcc.className).toContain("sm:h-[5.5rem]");
    // The eye (224px) is still much larger than the 88px seals.
    expect(children[1].className).toContain("sm:w-[14rem]");
  });

  it("keeps the title, tagline and portal links", () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Knowing Eye" })).toBeInTheDocument();
    expect(screen.getByText("Web-Based Examination Platform")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Examiner/ })).toHaveAttribute("href", "/examiner");
    expect(screen.getByRole("link", { name: /Examinee/ })).toHaveAttribute("href", "/examinee");
  });
});
